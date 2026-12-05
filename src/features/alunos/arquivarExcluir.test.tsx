// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render as renderizar, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErroApp } from "@/lib/erros";
import { ToastProvider } from "@/ui";
import { AlunoArquivadoPage } from "./AlunoArquivadoPage";
import { ArquivadosPage } from "./ArquivadosPage";
import { ListaDeAlunosPage } from "./ListaDeAlunosPage";
import { MenuDoAluno } from "./MenuDoAluno";

const navegar = vi.fn();
const invalidar = vi.fn();
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useNavigate: () => navegar,
  useRouter: () => ({ invalidate: invalidar }),
}));
const rpc = vi.fn();
vi.mock("@/lib/rpc", () => ({ rpc: (...args: unknown[]) => rpc(...args) }));
vi.mock("@/lib/sessao", () => ({ sair: vi.fn() }));

// O jsdom não implementa o <dialog> modal: abrir e fechar só mudam o atributo `open`.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

const render = (tela: ReactElement) => {
  renderizar(<ToastProvider>{tela}</ToastProvider>);
  return userEvent.setup();
};
const folhaAberta = () =>
  screen.getAllByRole("dialog", { hidden: true }).find((d) => (d as HTMLDialogElement).open)!;

beforeEach(() => {
  rpc.mockReset();
  navegar.mockReset();
  invalidar.mockReset();
});
afterEach(cleanup);

describe("⋯ da tela do aluno (regra 189)", () => {
  it("ativo: Arquivar aluno, confirmação do Figma e volta à Lista com o toast", async () => {
    rpc.mockResolvedValue(null);
    const user = render(<MenuDoAluno alunoId="a1" nome="Vinicius Alves" acao="arquivar" />);
    await user.click(screen.getByRole("button", { name: "Mais opções" }));
    await user.click(within(folhaAberta()).getByRole("button", { name: "Arquivar aluno" }));
    const folha = folhaAberta();
    expect(within(folha).getByText("Arquivar Vinicius?")).toBeInTheDocument();
    expect(folha).toHaveTextContent(
      "Vinicius deixa de ver o treino e sai da sua lista. O treino e as marcações ficam guardados. Para voltar, use Arquivados.",
    );
    await user.click(within(folha).getByRole("button", { name: "Arquivar aluno" }));
    expect(rpc).toHaveBeenCalledWith("archive_student", { p_student_id: "a1" });
    expect(await screen.findByText("Aluno arquivado.")).toBeInTheDocument();
    expect(navegar).toHaveBeenCalledWith({ to: "/professor", replace: true });
  });

  it("sem treino: Excluir Rafael?, Manter aluno é o principal e nada é apagado", async () => {
    const user = render(<MenuDoAluno alunoId="a2" nome="Rafael Torres" acao="excluir" />);
    await user.click(screen.getByRole("button", { name: "Mais opções" }));
    await user.click(within(folhaAberta()).getByRole("button", { name: "Excluir aluno" }));
    const folha = folhaAberta();
    expect(within(folha).getByText("Excluir Rafael?")).toBeInTheDocument();
    expect(folha).toHaveTextContent(
      "Rafael ainda não aceitou o convite. O cadastro e o convite serão apagados, e o link deixa de valer. Não dá para desfazer.",
    );
    await user.click(within(folha).getByRole("button", { name: "Manter aluno" }));
    expect(rpc).not.toHaveBeenCalled();
  });

  it("com treino: a confirmação avisa do treino e exclui", async () => {
    rpc.mockResolvedValue(null);
    const user = render(<MenuDoAluno alunoId="a2" nome="Rafael Torres" acao="excluir" comTreino />);
    await user.click(screen.getByRole("button", { name: "Mais opções" }));
    await user.click(within(folhaAberta()).getByRole("button", { name: "Excluir aluno" }));
    const folha = folhaAberta();
    expect(within(folha).getByText("Excluir Rafael mesmo com treino?")).toBeInTheDocument();
    expect(folha).toHaveTextContent(
      "Já existe um treino criado para Rafael, que ainda não aceitou o convite. Ao excluir, o cadastro, o treino e o convite serão apagados. Não dá para desfazer.",
    );
    await user.click(within(folha).getByRole("button", { name: "Excluir aluno" }));
    expect(rpc).toHaveBeenCalledWith("delete_student", { p_student_id: "a2" });
    expect(await screen.findByText("Aluno excluído.")).toBeInTheDocument();
  });

  it("aceitou o convite durante a confirmação: toast com o nome e a tela é relida", async () => {
    rpc.mockRejectedValue(new ErroApp("student_already_active"));
    const user = render(<MenuDoAluno alunoId="a2" nome="Rafael Torres" acao="excluir" />);
    await user.click(screen.getByRole("button", { name: "Mais opções" }));
    await user.click(within(folhaAberta()).getByRole("button", { name: "Excluir aluno" }));
    await user.click(within(folhaAberta()).getByRole("button", { name: "Excluir aluno" }));
    expect(
      await screen.findByText("Rafael já aceitou o convite. Use Arquivar aluno."),
    ).toBeInTheDocument();
    expect(invalidar).toHaveBeenCalled();
    expect(navegar).not.toHaveBeenCalled();
  });
});

describe("Aluno arquivado (regra 189)", () => {
  const aluno = {
    id: "a3",
    nome: "Marcos Lima",
    email: "marcos@exemplo.com",
    arquivadoEm: "2026-11-28T15:00:00Z",
  };

  it("textos do Figma e Reativar aluno sem ⋯", async () => {
    rpc.mockResolvedValue(null);
    const user = render(<AlunoArquivadoPage aluno={aluno} />);
    expect(screen.getByText("Arquivado")).toBeInTheDocument();
    expect(screen.getByText("Arquivado em 28/11")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Sem acesso ao treino. O treino e as marcações ficam guardados. Ao reativar, Marcos volta a ver o treino.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mais opções" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reativar aluno" }));
    expect(rpc).toHaveBeenCalledWith("unarchive_student", { p_student_id: "a3" });
    expect(await screen.findByText("Aluno reativado.")).toBeInTheDocument();
    expect(invalidar).toHaveBeenCalled();
  });

  it("com outro professor: toast de erro com o nome, nada muda", async () => {
    rpc.mockRejectedValue(new ErroApp("student_has_other_teacher"));
    const user = render(<AlunoArquivadoPage aluno={aluno} />);
    await user.click(screen.getByRole("button", { name: "Reativar aluno" }));
    expect(
      await screen.findByText("Marcos já está com outro professor. Não dá para reativar."),
    ).toBeInTheDocument();
    expect(invalidar).not.toHaveBeenCalled();
  });
});

describe("Atalho e lista de Arquivados (regra 189)", () => {
  const linha = { id: "a1", nome: "Ana", status: "ativo" as const, detalhe: "Treinou hoje" };

  it("o atalho só aparece com arquivados e abre a tela deles", async () => {
    const user = render(<ListaDeAlunosPage linhas={[linha]} arquivados={2} />);
    expect(screen.getByText("1 aluno")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Arquivados (2) ›" }));
    expect(navegar).toHaveBeenCalledWith({ to: "/professor/arquivados" });
    cleanup();
    render(<ListaDeAlunosPage linhas={[linha]} />);
    expect(screen.queryByRole("button", { name: /Arquivados/ })).not.toBeInTheDocument();
  });

  it("Arquivados: chip, data e toque abre o aluno", async () => {
    const user = render(
      <ArquivadosPage
        linhas={[
          { id: "a3", nome: "Marcos Lima", status: "arquivado", detalhe: "Arquivado em 28/11" },
        ]}
      />,
    );
    expect(screen.getByText("1 aluno")).toBeInTheDocument();
    expect(screen.getByText("Arquivado em 28/11")).toBeInTheDocument();
    await user.click(screen.getByText("Marcos Lima"));
    expect(navegar).toHaveBeenCalledWith({
      to: "/professor/alunos/$alunoId",
      params: { alunoId: "a3" },
    });
  });
});
