// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render as renderizar, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/ui";
import { AlunoVinculadoPage } from "./AlunoVinculadoPage";
import type { AlunoVinculado } from "./alunoVinculado";

const navegar = vi.fn();
const invalidar = vi.fn();
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useNavigate: () => navegar,
  useRouter: () => ({ invalidate: invalidar }),
}));
const rpc = vi.fn();
vi.mock("@/lib/rpc", () => ({ rpc: (...args: unknown[]) => rpc(...args) }));

// O jsdom não implementa o <dialog> modal: abrir e fechar só mudam o atributo `open`.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

const render = (tela: ReactElement) => renderizar(<ToastProvider>{tela}</ToastProvider>);

const AGENDADO = { id: "w2", nome: "Hipertrofia · Fase 3", inicio: "2026-12-01" };

// Figma "Professor · Acompanhar", Aluno · 1 Resumo.
const comTreino: AlunoVinculado = {
  id: "a1",
  nome: "Vinicius Alves",
  status: "ativo",
  treino: {
    nome: "Hipertrofia · Fase 2",
    situacao: "Semana 4 de 8",
    progresso: 25 / 56,
    feitos: 12,
    inicio: "05/10",
    fim: "29/11",
  },
  agendado: null,
  acoes: ["editar", "agendar"],
  perfilAtualizadoEm: "2026-10-20",
  treinosAnteriores: 2,
  ultimaAvaliacao: "2026-09-14",
};

// Figma Aluno · 3 Sem treino.
const semTreino: AlunoVinculado = {
  id: "a2",
  nome: "Carla Mendes",
  status: "sem_treino",
  treino: null,
  agendado: null,
  acoes: ["criar"],
  perfilAtualizadoEm: "2026-09-02",
  treinosAnteriores: 1,
  ultimaAvaliacao: null,
};

beforeEach(() => {
  navegar.mockReset();
  invalidar.mockReset();
  rpc.mockReset();
});
afterEach(cleanup);

describe("Tela do aluno vinculado (regras 5, 10, 68, 114 e 144)", () => {
  it("mostra o nome, o chip do status e o cartão do treino", () => {
    render(<AlunoVinculadoPage aluno={comTreino} />);
    expect(screen.getByRole("heading", { name: "Vinicius Alves" })).toBeVisible();
    expect(screen.getByText("Ativo")).toBeVisible();
    expect(screen.getByText("Treino ativo")).toBeVisible();
    expect(screen.getByText("Hipertrofia · Fase 2")).toBeVisible();
    expect(screen.getByText("Semana 4 de 8")).toBeVisible();
    expect(screen.getByText("12")).toBeVisible();
    expect(screen.getByText("treinos feitos")).toBeVisible();
    expect(screen.getByText("Início 05/10")).toBeVisible();
    expect(screen.getByText("Fim 29/11")).toBeVisible();
    expect(screen.getByRole("progressbar").firstElementChild).toHaveStyle({
      width: `${(25 / 56) * 100}%`,
    });
    expect(screen.queryByText("Sem treino ativo")).not.toBeInTheDocument();
  });

  it("um treino feito fica no singular", () => {
    const treino = { ...comTreino.treino!, feitos: 1 };
    render(<AlunoVinculadoPage aluno={{ ...comTreino, treino }} />);
    expect(screen.getByText("treino feito")).toBeVisible();
  });

  it("treino concluído: troca a semana e enche a barra (regra 5)", () => {
    const treino = { ...comTreino.treino!, situacao: "Treino concluído", progresso: 1 };
    render(<AlunoVinculadoPage aluno={{ ...comTreino, treino }} />);
    expect(screen.getByText("Treino concluído")).toBeVisible();
    expect(screen.queryByText(/^Semana/)).not.toBeInTheDocument();
    expect(screen.getByRole("progressbar").firstElementChild).toHaveStyle({ width: "100%" });
  });

  it("sem treino ativo: aviso com o primeiro nome e sem cartão (regra 144)", () => {
    render(<AlunoVinculadoPage aluno={semTreino} />);
    expect(screen.getByText("Sem treino")).toBeVisible();
    expect(screen.getByText("Sem treino ativo")).toBeVisible();
    expect(
      screen.getByText("Carla não tem treino ativo. Crie um para Carla voltar a treinar."),
    ).toBeVisible();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it('sem treino ativo e com agendado: sem o aviso "Sem treino ativo" (regra 152 (4))', () => {
    render(<AlunoVinculadoPage aluno={{ ...semTreino, agendado: AGENDADO, acoes: [] }} />);
    expect(screen.queryByText("Sem treino ativo")).not.toBeInTheDocument();
    expect(screen.getByText("Próximo treino agendado")).toBeVisible();
  });
});

describe("Treino agendado (regras 75, 106, 118 e 152)", () => {
  const comAgendado: AlunoVinculado = { ...comTreino, agendado: AGENDADO, acoes: ["editar"] };

  it("o aviso aparece e Agendar novo treino some", () => {
    render(<AlunoVinculadoPage aluno={comAgendado} />);
    expect(screen.getByText("Próximo treino agendado")).toBeVisible();
    expect(
      screen.getByText("Hipertrofia · Fase 3 começa em 01/12. Só você vê até lá."),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Agendar novo treino" })).toBeNull();
    expect(screen.getByRole("button", { name: "Editar treino" })).toBeVisible();
  });

  it("Alterar treino agendado abre a montagem do agendado", async () => {
    render(<AlunoVinculadoPage aluno={comAgendado} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Alterar treino agendado" }));
    expect(navegar).toHaveBeenCalledWith({
      to: "/professor/alunos/$alunoId/alterar-agendado",
      params: { alunoId: "a1" },
    });
  });

  it("Cancelar agendamento pergunta; Manter não cancela", async () => {
    const u = userEvent.setup();
    render(<AlunoVinculadoPage aluno={comAgendado} />);
    await u.click(screen.getByRole("button", { name: "Cancelar agendamento" }));
    const folha = screen.getByRole("dialog", { name: "Cancelar o treino agendado?" });
    expect(within(folha).getByText("O treino atual continua ativo.")).toBeVisible();
    await u.click(within(folha).getByRole("button", { name: "Manter agendamento" }));
    expect(rpc).not.toHaveBeenCalled();
  });

  it("Cancelar agendamento confirma, chama o servidor e relê a tela", async () => {
    const u = userEvent.setup();
    render(<AlunoVinculadoPage aluno={comAgendado} />);
    await u.click(screen.getByRole("button", { name: "Cancelar agendamento" }));
    const folha = screen.getByRole("dialog", { name: "Cancelar o treino agendado?" });
    await u.click(within(folha).getByRole("button", { name: "Cancelar agendamento" }));
    expect(rpc).toHaveBeenCalledWith("cancel_scheduled_workout", { p_workout_id: "w2" });
    expect(invalidar).toHaveBeenCalled();
  });

  it("sem treino atual, a folha não fala do atual (regra 152 (4))", async () => {
    const u = userEvent.setup();
    render(<AlunoVinculadoPage aluno={{ ...semTreino, agendado: AGENDADO, acoes: [] }} />);
    await u.click(screen.getByRole("button", { name: "Cancelar agendamento" }));
    expect(screen.queryByText("O treino atual continua ativo.")).not.toBeInTheDocument();
  });

  it("nome longo trunca em 1 linha (regra 114), no título e no cartão", () => {
    const nome = "Juliana Aparecida de Souza Costa Albuquerque Nogueira";
    const treino = { ...comTreino.treino!, nome: `Treino de ${nome}` };
    render(<AlunoVinculadoPage aluno={{ ...comTreino, nome, treino }} />);
    expect(screen.getByRole("heading", { name: nome })).toHaveClass("truncate");
    expect(screen.getByText(`Treino de ${nome}`)).toHaveClass("truncate");
  });

  it("voltar leva à lista", async () => {
    render(<AlunoVinculadoPage aluno={comTreino} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Voltar" }));
    expect(navegar).toHaveBeenCalledWith({ to: "/professor" });
  });
});

describe("Atalhos de acompanhamento (regra 68; fatia 7a)", () => {
  const atalho = (nome: RegExp) => screen.getByRole("button", { name: nome });

  it("com treino ativo: os quatro atalhos, com os detalhes do Figma", () => {
    render(<AlunoVinculadoPage aluno={comTreino} />);
    expect(atalho(/^Calendário/)).toHaveTextContent("Marcações dos treinos feitos");
    expect(atalho(/^Progressão de carga/)).toHaveTextContent("Última carga de cada exercício");
    expect(atalho(/^Perfil/)).toHaveTextContent("Atualizado em 20/10");
    expect(atalho(/^Histórico de treinos/)).toHaveTextContent("2 treinos anteriores");
  });

  it("sem treino ativo: só Perfil e Histórico (Aluno · 3), no singular", () => {
    render(<AlunoVinculadoPage aluno={semTreino} />);
    expect(screen.queryByRole("button", { name: /^Calendário/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Progressão/ })).toBeNull();
    expect(atalho(/^Perfil/)).toHaveTextContent("Atualizado em 02/09");
    expect(atalho(/^Histórico de treinos/)).toHaveTextContent("1 treino anterior");
  });

  it("o atalho de avaliações mostra a data do último exame, ou o convite a esperar", () => {
    const { rerender } = render(<AlunoVinculadoPage aluno={comTreino} />);
    expect(atalho(/^Avaliações físicas/)).toHaveTextContent("Último exame em 14/09");
    rerender(
      <ToastProvider>
        <AlunoVinculadoPage aluno={{ ...comTreino, ultimaAvaliacao: null }} />
      </ToastProvider>,
    );
    expect(atalho(/^Avaliações físicas/)).toHaveTextContent("Nenhum exame ainda");
  });

  it("perfil ainda não preenchido e nenhum treino anterior", () => {
    const aluno = { ...comTreino, perfilAtualizadoEm: null, treinosAnteriores: 0 };
    render(<AlunoVinculadoPage aluno={aluno} />);
    expect(atalho(/^Perfil/)).toHaveTextContent("Ainda sem dados");
    expect(atalho(/^Histórico de treinos/)).toHaveTextContent("Nenhum treino anterior");
  });

  it.each([
    [/^Calendário/, "/professor/alunos/$alunoId/calendario"],
    [/^Progressão de carga/, "/professor/alunos/$alunoId/progressao"],
    [/^Perfil/, "/professor/alunos/$alunoId/perfil"],
    [/^Histórico de treinos/, "/professor/alunos/$alunoId/historico"],
  ])("%s leva à tela de acompanhamento", async (nome, rota) => {
    render(<AlunoVinculadoPage aluno={comTreino} />);
    await userEvent.setup().click(atalho(nome));
    expect(navegar).toHaveBeenCalledWith({ to: rota, params: { alunoId: "a1" } });
  });
});

describe("Rodapé: o botão só aparece quando o destino existe", () => {
  it("com treino ativo no meio: Agendar novo treino abre a montagem no modo agendar (#97)", async () => {
    render(<AlunoVinculadoPage aluno={comTreino} />);
    expect(screen.getByRole("button", { name: "Editar treino" })).toBeVisible();
    await userEvent.setup().click(screen.getByRole("button", { name: "Agendar novo treino" }));
    expect(navegar).toHaveBeenCalledWith({
      to: "/professor/alunos/$alunoId/criar-treino",
      params: { alunoId: comTreino.id },
      search: { modo: "agendar" },
    });
  });

  it("Editar treino abre o treino ativo (#96)", async () => {
    render(<AlunoVinculadoPage aluno={comTreino} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Editar treino" }));
    expect(navegar).toHaveBeenCalledWith({
      to: "/professor/alunos/$alunoId/editar-treino",
      params: { alunoId: comTreino.id },
    });
  });

  it("Criar treino leva ao início da montagem (#90)", async () => {
    render(<AlunoVinculadoPage aluno={semTreino} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Criar treino" }));
    expect(navegar).toHaveBeenCalledWith({
      to: "/professor/alunos/$alunoId/criar-treino",
      params: { alunoId: "a2" },
    });
  });

  it("com destino, o botão navega; Criar treino é o principal", async () => {
    const destino = { to: "/professor/cadastrar-aluno" } as const;
    render(<AlunoVinculadoPage aluno={semTreino} destinos={{ criar: () => destino }} />);
    const criar = screen.getByRole("button", { name: "Criar treino" });
    expect(criar).toHaveClass("bg-bg-brand");
    await userEvent.setup().click(criar);
    expect(navegar).toHaveBeenCalledWith(destino);
  });

  it("Editar e Agendar ficam no contorno, e só os que têm destino aparecem", () => {
    const destino = { to: "/professor" } as const;
    render(<AlunoVinculadoPage aluno={comTreino} destinos={{ editar: () => destino }} />);
    expect(screen.getByRole("button", { name: "Editar treino" })).not.toHaveClass("bg-bg-brand");
    expect(screen.queryByRole("button", { name: "Agendar novo treino" })).toBeNull();
  });
});
