// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErroApp } from "@/lib/erros";
import { ToastProvider } from "@/ui";
import { AlunoComConvitePage } from "./AlunoComConvitePage";
import type { AlunoComConvite } from "./conviteDoAluno";

const navegar = vi.fn();
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useNavigate: () => navegar,
  useRouter: () => ({ invalidate: vi.fn() }),
}));
const rpc = vi.fn();
vi.mock("@/lib/rpc", () => ({ rpc: (...args: unknown[]) => rpc(...args) }));
const chamarFuncao = vi.fn();
vi.mock("@/lib/funcoes", () => ({
  chamarFuncao: (...args: unknown[]) => chamarFuncao(...args),
}));

const agora = new Date("2026-10-29T12:00:00Z");
const pendente = {
  aluno: { id: "s1", nome: "Rafael Torres", email: "rafael@exemplo.com" },
  convite: {
    id: "i1",
    status: "pending",
    expires_at: "2026-11-03T12:00:00Z",
    created_at: "2026-10-27T12:00:00Z",
    declined_at: null,
    email_sent_at: null,
  },
} satisfies AlunoComConvite;
const novoLink = { invite_id: "i2", token: "tok-novo", expires_at: "2026-11-05T12:00:00Z" };

function abrir(dados: AlunoComConvite = pendente) {
  render(
    <ToastProvider>
      <AlunoComConvitePage {...dados} agora={agora} />
    </ToastProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  navegar.mockReset();
  rpc.mockReset();
  chamarFuncao.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("Convite pendente (regras 55 e 58)", () => {
  it("mostra o aluno, o chip, o e-mail e a validade", () => {
    abrir();
    expect(screen.getByRole("heading", { name: "Rafael Torres" })).toBeVisible();
    expect(screen.getByText("Convite pendente")).toBeVisible();
    expect(screen.getByText("rafael@exemplo.com")).toBeVisible();
    expect(screen.getByText("Convite válido até 03/11")).toBeVisible();
    expect(screen.getByText("Enviado em 27/10. O aluno ainda não criou o acesso.")).toBeVisible();
  });

  it('"Reenviar convite" gera o link novo e só depois envia por e-mail (regra 140)', async () => {
    rpc.mockResolvedValue(novoLink);
    const usuario = abrir();
    await usuario.click(screen.getByRole("button", { name: "Reenviar convite" }));
    expect(rpc).toHaveBeenCalledWith("reissue_invite", { p_invite_id: "i1" });
    expect(await screen.findByText("Convite enviado por e-mail.")).toBeVisible();
    expect(chamarFuncao).toHaveBeenCalledWith("enviar-convite", { token: "tok-novo" });
    expect(screen.getByRole("heading", { name: "Convite gerado" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Reenviar em 60 s" })).toBeDisabled();
  });

  it("reenvio com falha no e-mail: toast da regra 136 e o link novo segue para copiar", async () => {
    rpc.mockResolvedValue(novoLink);
    chamarFuncao.mockImplementation(() => Promise.reject(new ErroApp("email_send_failed")));
    const usuario = abrir();
    const copiar = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: copiar },
      configurable: true,
    });
    await usuario.click(screen.getByRole("button", { name: "Reenviar convite" }));
    expect(
      await screen.findByText("E-mail não enviado. Copie o link e envie por WhatsApp."),
    ).toBeVisible();
    await usuario.click(screen.getByRole("button", { name: "Copiar link" }));
    expect(copiar).toHaveBeenCalledWith(`${window.location.origin}/c/tok-novo`);
  });

  it('enviado há 18 s: "Reenviar em 42 s" desabilitado (regra 139, tela 4)', () => {
    const enviadoEm = new Date(Date.now() - 18_000).toISOString();
    abrir({ ...pendente, convite: { ...pendente.convite, email_sent_at: enviadoEm } });
    expect(screen.getByRole("button", { name: "Reenviar em 42 s" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Corrigir e-mail" })).toBeEnabled();
  });

  it('sem "Copiar link": o texto de apoio aponta para Reenviar convite (regra 142)', () => {
    abrir();
    expect(screen.queryByRole("button", { name: "Copiar link" })).toBeNull();
    expect(
      screen.getByText(
        "O link só aparece quando é gerado: para pegar outro, toque em Reenviar convite (o anterior deixa de valer).",
      ),
    ).toBeVisible();
  });

  it("sem e-mail no cadastro: o texto diz isso e não há Corrigir e-mail", () => {
    abrir({ ...pendente, aluno: { ...pendente.aluno, email: null } });
    expect(screen.getByText("Sem e-mail no cadastro")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Corrigir e-mail" })).toBeNull();
  });

  it('sem e-mail: Reenviar convite leva a "Convite gerado" com Copiar link (regra 142)', async () => {
    rpc.mockResolvedValue(novoLink);
    const usuario = abrir({ ...pendente, aluno: { ...pendente.aluno, email: null } });
    await usuario.click(screen.getByRole("button", { name: "Reenviar convite" }));
    expect(await screen.findByRole("heading", { name: "Convite gerado" })).toBeVisible();
    expect(screen.getByText("Convite reenviado.")).toBeVisible();
    expect(chamarFuncao).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Copiar link" })).toBeVisible();
    expect(screen.getByText(/Copie e envie por WhatsApp ou outro app\./)).toBeVisible();
  });

  it("voltar leva à área do professor", async () => {
    const usuario = abrir();
    await usuario.click(screen.getByRole("button", { name: "Voltar" }));
    expect(navegar).toHaveBeenCalledWith({ to: "/professor" });
  });
});

describe("Corrigir e-mail (regra 58)", () => {
  it("edita o e-mail e reenvia com o link novo", async () => {
    rpc.mockResolvedValue(novoLink);
    const usuario = abrir();
    await usuario.click(screen.getByRole("button", { name: "Corrigir e-mail" }));
    const campo = screen.getByLabelText("E-mail do convite");
    expect(campo).toHaveValue("rafael@exemplo.com");
    expect(screen.getByText("O link anterior deixa de valer")).toBeVisible();
    expect(
      screen.getByText("O novo link vale por 7 dias. Confira o e-mail antes de reenviar."),
    ).toBeVisible();
    await usuario.clear(campo);
    await usuario.type(campo, "rafael@exemplo.com.br");
    await usuario.click(screen.getByRole("button", { name: "Corrigir e reenviar" }));
    expect(rpc).toHaveBeenCalledWith("reissue_invite", {
      p_invite_id: "i1",
      p_new_email: "rafael@exemplo.com.br",
    });
    expect(await screen.findByText("Convite enviado por e-mail.")).toBeVisible();
    expect(chamarFuncao).toHaveBeenCalledWith("enviar-convite", { token: "tok-novo" });
  });

  it("voltar sai da correção sem reenviar", async () => {
    const usuario = abrir();
    await usuario.click(screen.getByRole("button", { name: "Corrigir e-mail" }));
    await usuario.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("button", { name: "Reenviar convite" })).toBeVisible();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("e-mail inválido ou já usado por outro aluno: erro no campo", async () => {
    rpc.mockRejectedValue(new ErroApp("student_email_taken"));
    const usuario = abrir();
    await usuario.click(screen.getByRole("button", { name: "Corrigir e-mail" }));
    const campo = screen.getByLabelText("E-mail do convite");
    await usuario.clear(campo);
    await usuario.type(campo, "rafael@");
    await usuario.click(screen.getByRole("button", { name: "Corrigir e reenviar" }));
    expect(
      await screen.findByText("Digite um e-mail válido, como nome@exemplo.com."),
    ).toBeVisible();
    expect(rpc).not.toHaveBeenCalled();
    await usuario.clear(campo);
    await usuario.type(campo, "ana@exemplo.com");
    await usuario.click(screen.getByRole("button", { name: "Corrigir e reenviar" }));
    expect(await screen.findByText("Você já tem um aluno com este e-mail.")).toBeVisible();
  });
});

describe("Convite expirado (regra 58)", () => {
  const expirado: AlunoComConvite = {
    aluno: { id: "s2", nome: "Beatriz Nunes", email: null },
    convite: { ...pendente.convite, id: "i3", expires_at: "2026-10-24T12:00:00Z" },
  };

  it("mostra quando expirou e gera um novo", async () => {
    rpc.mockResolvedValue(novoLink);
    const usuario = abrir(expirado);
    expect(screen.getByText("Convite expirado")).toBeVisible();
    expect(screen.getByText("Este convite expirou em 24/10")).toBeVisible();
    expect(
      screen.getByText(
        "O link antigo não funciona mais. Gere um novo convite para Beatriz Nunes criar o acesso.",
      ),
    ).toBeVisible();
    await usuario.click(screen.getByRole("button", { name: "Gerar novo convite" }));
    expect(rpc).toHaveBeenCalledWith("reissue_invite", { p_invite_id: "i3" });
    expect(await screen.findByRole("heading", { name: "Convite gerado" })).toBeVisible();
  });
});

describe("Convite recusado (regra 102)", () => {
  const recusado: AlunoComConvite = {
    ...pendente,
    convite: { ...pendente.convite, status: "declined", declined_at: "2026-10-27T15:00:00Z" },
  };

  it("mostra a data da recusa e envia um novo", async () => {
    rpc.mockResolvedValue(novoLink);
    const usuario = abrir(recusado);
    expect(screen.getByText("Convite recusado")).toBeVisible();
    expect(screen.getByText("Recusou o convite em 27/10")).toBeVisible();
    expect(
      screen.getByText("O link foi encerrado. Envie outro convite se quiser tentar de novo."),
    ).toBeVisible();
    await usuario.click(screen.getByRole("button", { name: "Enviar novo convite" }));
    expect(rpc).toHaveBeenCalledWith("reissue_invite", { p_invite_id: "i1" });
  });
});

describe("Erros ao reenviar", () => {
  it("aluno que já ativou o acesso: toast e volta à área", async () => {
    rpc.mockRejectedValue(new ErroApp("student_already_linked"));
    const usuario = abrir();
    await usuario.click(screen.getByRole("button", { name: "Reenviar convite" }));
    expect(await screen.findByText("Este aluno já ativou o acesso.")).toBeVisible();
    expect(navegar).toHaveBeenCalledWith({ to: "/professor" });
  });

  it("sem conexão: toast e a tela fica", async () => {
    rpc.mockRejectedValue(new ErroApp("sem_conexao"));
    const usuario = abrir();
    await usuario.click(screen.getByRole("button", { name: "Reenviar convite" }));
    expect(await screen.findByText("Sem conexão. Tente de novo.")).toBeVisible();
    expect(navegar).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Reenviar convite" })).toBeEnabled();
  });
});

describe("Recusa sem data registrada", () => {
  it("diz só que recusou, sem inventar a data", () => {
    abrir({ ...pendente, convite: { ...pendente.convite, status: "declined", declined_at: null } });
    expect(screen.getByText("Recusou o convite")).toBeVisible();
  });
});

describe("Treino montado antes do aceite (regras 122 e 153)", () => {
  const cartao = {
    nome: "Hipertrofia · Fase 3",
    situacao: "8 semanas",
    progresso: 0,
    feitos: 0,
    inicio: "29/10",
    fim: "23/12",
  };

  it("sem treino: Criar treino em contorno, e o laranja continua sendo Reenviar convite", async () => {
    const u = abrir({ ...pendente, treino: { cartao: null, agendado: null, acoes: ["criar"] } });
    expect(screen.queryByText("Treino salvo")).not.toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Criar treino" }));
    expect(navegar).toHaveBeenCalledWith({
      to: "/professor/alunos/$alunoId/criar-treino",
      params: { alunoId: "s1" },
    });
    expect(screen.getByRole("button", { name: /^Reenviar convite/ })).toBeVisible();
  });

  it("com treino: cartão Treino salvo e Editar treino", async () => {
    const u = abrir({
      ...pendente,
      treino: { cartao, agendado: null, acoes: ["editar", "agendar"] },
    });
    expect(screen.getByText("Treino salvo")).toBeVisible();
    expect(screen.getByText("Hipertrofia · Fase 3")).toBeVisible();
    expect(screen.getByText("8 semanas")).toBeVisible();
    expect(screen.getByText("treinos feitos")).toBeVisible();
    await u.click(screen.getByRole("button", { name: "Editar treino" }));
    expect(navegar).toHaveBeenCalledWith({
      to: "/professor/alunos/$alunoId/editar-treino",
      params: { alunoId: "s1" },
    });
    // #97: agendar em contorno, no modo agendar.
    const agendar = screen.getByRole("button", { name: "Agendar novo treino" });
    expect(agendar).not.toHaveClass("bg-bg-brand");
    await u.click(agendar);
    expect(navegar).toHaveBeenCalledWith({
      to: "/professor/alunos/$alunoId/criar-treino",
      params: { alunoId: "s1" },
      search: { modo: "agendar" },
    });
  });

  it("com agendado: o aviso aparece e Agendar novo treino some", () => {
    abrir({
      ...pendente,
      treino: {
        cartao,
        agendado: { id: "w2", nome: "Fase 4", inicio: "2026-12-30" },
        acoes: ["editar"],
      },
    });
    expect(screen.getByText("Próximo treino agendado")).toBeVisible();
    expect(screen.getByText("Fase 4 começa em 30/12. Só você vê até lá.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Alterar treino agendado" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Agendar novo treino" })).not.toBeInTheDocument();
  });

  it("vale também para o convite recusado", () => {
    abrir({
      ...pendente,
      convite: { ...pendente.convite, status: "declined", declined_at: "2026-10-28T12:00:00Z" },
      treino: { cartao: null, agendado: null, acoes: ["criar"] },
    });
    expect(screen.getByRole("button", { name: "Criar treino" })).toBeVisible();
  });
});

describe("Aluno sem convite (regra 164)", () => {
  const semConvite: AlunoComConvite = { aluno: pendente.aluno, convite: null };
  const primeiroLink = {
    invite_id: "i9",
    token: "tok-primeiro",
    expires_at: "2026-11-05T12:00:00Z",
  };

  it("chip neutro, o aviso de convite não enviado, Enviar convite (laranja) e Criar treino", async () => {
    const u = abrir({ ...semConvite, treino: { cartao: null, agendado: null, acoes: ["criar"] } });
    expect(screen.getByRole("heading", { name: "Rafael Torres" })).toBeVisible();
    expect(screen.getByText("Sem convite")).toBeVisible();
    expect(screen.getByText("rafael@exemplo.com")).toBeVisible();
    expect(screen.getByText("Convite ainda não enviado")).toBeVisible();
    expect(
      screen.getByText(
        "Monte o treino agora e envie o convite quando estiver pronto. O convite vale 7 dias a partir do envio.",
      ),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Enviar convite" })).toBeEnabled();
    // Mudar o e-mail está fora da #135; "Reenviar" e "Copiar link" não existem antes do envio.
    expect(screen.queryByRole("button", { name: "Corrigir e-mail" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reenviar/ })).not.toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Criar treino" }));
    expect(navegar).toHaveBeenCalledWith({
      to: "/professor/alunos/$alunoId/criar-treino",
      params: { alunoId: "s1" },
    });
  });

  it("com treino: cartão Treino salvo, Editar treino e Agendar novo treino (#97)", () => {
    abrir({
      ...semConvite,
      treino: {
        cartao: {
          nome: "Hipertrofia · Fase 3",
          situacao: "8 semanas",
          progresso: 0,
          feitos: 0,
          inicio: "03/11",
          fim: "28/12",
        },
        agendado: null,
        acoes: ["editar", "agendar"],
      },
    });
    expect(screen.getByText("Treino salvo")).toBeVisible();
    expect(screen.getByRole("button", { name: "Editar treino" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Agendar novo treino" })).toBeVisible();
  });

  it('com e-mail: "Enviar convite" gera o primeiro convite e abre "Convite gerado", sem enviar sozinho', async () => {
    rpc.mockResolvedValue(primeiroLink);
    const u = abrir(semConvite);
    await u.click(screen.getByRole("button", { name: "Enviar convite" }));
    expect(rpc).toHaveBeenCalledWith("send_student_invite", { p_student_id: "s1" });
    expect(await screen.findByRole("heading", { name: "Convite gerado" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Enviar por e-mail" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Copiar link" })).toBeVisible();
    expect(chamarFuncao).not.toHaveBeenCalled();
  });

  it('sem e-mail: "Copiar link" é a ação principal', async () => {
    rpc.mockResolvedValue(primeiroLink);
    const u = abrir({ aluno: { ...pendente.aluno, email: null }, convite: null });
    expect(screen.getByText("Sem e-mail no cadastro")).toBeVisible();
    await u.click(screen.getByRole("button", { name: "Enviar convite" }));
    expect(await screen.findByRole("heading", { name: "Convite gerado" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Enviar por e-mail" })).not.toBeInTheDocument();
    const copiar = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: copiar },
      configurable: true,
    });
    await u.click(screen.getByRole("button", { name: "Copiar link" }));
    expect(copiar).toHaveBeenCalledWith(`${window.location.origin}/c/tok-primeiro`);
  });

  it("convite já enviado (outra aba): toast e volta à área", async () => {
    rpc.mockRejectedValue(new ErroApp("invite_already_sent"));
    const u = abrir(semConvite);
    await u.click(screen.getByRole("button", { name: "Enviar convite" }));
    expect(
      await screen.findByText("O convite já foi enviado. Use Reenviar convite."),
    ).toBeVisible();
    expect(navegar).toHaveBeenCalledWith({ to: "/professor" });
  });
});
