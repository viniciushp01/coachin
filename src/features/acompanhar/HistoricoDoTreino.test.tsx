// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AlunoAcompanhado } from "./dados";
import type {
  ExercicioDoTreinoPassado,
  FichaDoTreinoPassado,
  TreinoPassado,
} from "./dadosTreinoPassado";
import { FichaDoTreinoPassadoPage, TreinoPassadoPage } from "./HistoricoDoTreino";

afterEach(cleanup);

const aluno: AlunoAcompanhado = {
  id: "s1",
  contaId: "u1",
  nome: "Vinicius Alves",
  fuso: "America/Sao_Paulo",
  hoje: "2026-12-05",
};

const treino: TreinoPassado = {
  aluno,
  id: "w1",
  nome: "Hipertrofia · Fase 1",
  inicio: "2026-08-10",
  fim: "2026-10-04",
  semanas: 8,
  feitos: 24,
  fichas: [
    { id: "d1", letra: "A", nome: "Peito e tríceps", exercicios: 5, feitas: 9 },
    { id: "d2", letra: "B", nome: "Costas e bíceps", exercicios: 3, feitas: 1 },
  ],
};

const exercicio = (
  nome: string,
  extra: Partial<ExercicioDoTreinoPassado> = {},
): ExercicioDoTreinoPassado => ({
  exercicioId: nome,
  nome,
  medida: "reps",
  modoDeCarga: "required",
  series: 4,
  reps: "10",
  descanso: 90,
  observacao: null,
  visivel: true,
  cargaAoFim: null,
  cargaAtual: null,
  ...extra,
});

const ficha: FichaDoTreinoPassado = {
  aluno,
  treino: { id: "w1", nome: "Hipertrofia · Fase 1", inicio: "2026-08-10", fim: "2026-10-04" },
  letra: "B",
  nome: "Costas e bíceps",
  exercicios: [
    exercicio("Puxada frontal", {
      observacao: "Mantenha o peito aberto.",
      cargaAoFim: { kg: 50, dia: "2026-09-27" },
      cargaAtual: 55,
    }),
    exercicio("Remada curvada", { cargaAoFim: { kg: 35, dia: "2026-09-20" }, cargaAtual: 35 }),
    exercicio("Rosca direta", { cargaAtual: 20 }),
    exercicio("Prancha", { modoDeCarga: "none" }),
    exercicio("Exercício de outro professor", { visivel: false }),
  ],
};

describe("Treino passado (regra 188; Figma 3b · 4 e 5 · 3)", () => {
  it("aluno: nome, período com treinos feitos e um cartão por ficha que abre a ficha", async () => {
    const abrir = vi.fn();
    render(<TreinoPassadoPage treino={treino} aoVoltar={vi.fn()} aoAbrirFicha={abrir} />);
    expect(screen.getByRole("heading", { name: "Hipertrofia · Fase 1" })).toBeVisible();
    expect(screen.getByText("10/08 – 04/10 · 8 semanas · 24 treinos feitos")).toBeVisible();
    expect(screen.getByText("Peito e tríceps · 5 exercícios")).toBeVisible();
    expect(screen.getByText("Feita 9 vezes")).toBeVisible();
    expect(screen.getByText("Feita 1 vez")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /Ficha B/ }));
    expect(abrir).toHaveBeenCalledWith("d2");
  });

  it("professor: o nome do aluno vem antes", () => {
    render(
      <TreinoPassadoPage treino={treino} professor aoVoltar={vi.fn()} aoAbrirFicha={vi.fn()} />,
    );
    expect(
      screen.getByText("Vinicius Alves · 10/08 – 04/10 · 8 semanas · 24 treinos feitos"),
    ).toBeVisible();
  });
});

describe("Ficha do treino passado em leitura (regra 188; Figma 3b · 5 e 5 · 4)", () => {
  const itens = () => screen.getAllByRole("listitem");

  it("cabeçalho com a ficha e o treino; professor vê o nome do aluno", () => {
    render(<FichaDoTreinoPassadoPage ficha={ficha} professor aoVoltar={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Ficha B" })).toBeVisible();
    expect(screen.getByText("Costas e bíceps · 5 exercícios")).toBeVisible();
    expect(screen.getByText("Vinicius Alves · Hipertrofia · Fase 1 · 10/08 – 04/10")).toBeVisible();
  });

  it("carga ao fim do treino com 'Hoje: X kg' só quando a atual difere", () => {
    render(<FichaDoTreinoPassadoPage ficha={ficha} aoVoltar={vi.fn()} />);
    expect(screen.getByText("Hipertrofia · Fase 1 · 10/08 – 04/10")).toBeVisible();
    const [puxada, remada] = itens();
    expect(within(puxada!).getByText("Carga ao fim do treino")).toBeVisible();
    expect(within(puxada!).getByText("50")).toBeVisible();
    expect(within(puxada!).getByText("Registrada em 27/09")).toBeVisible();
    expect(within(puxada!).getByText("Hoje: 55 kg")).toBeVisible();
    expect(within(puxada!).getByText("Mantenha o peito aberto.")).toBeVisible();
    expect(within(remada!).getByText("Registrada em 20/09")).toBeVisible();
    expect(within(remada!).queryByText(/Hoje:/)).toBeNull();
  });

  it("sem registro até o fim, sem carga (regra 123) e exercício que o professor não enxerga", () => {
    render(<FichaDoTreinoPassadoPage ficha={ficha} aoVoltar={vi.fn()} />);
    const [, , rosca, prancha, oculto] = itens();
    expect(within(rosca!).getByText("Nenhuma carga registrada até o fim do treino")).toBeVisible();
    expect(within(rosca!).queryByText(/Hoje:/)).toBeNull();
    expect(within(prancha!).queryByText("Carga ao fim do treino")).toBeNull();
    expect(within(oculto!).queryByText("Carga ao fim do treino")).toBeNull();
  });

  it("só leitura: nenhum botão além de voltar", () => {
    render(<FichaDoTreinoPassadoPage ficha={ficha} aoVoltar={vi.fn()} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });
});
