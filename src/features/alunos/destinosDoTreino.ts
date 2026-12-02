import type { NavigateOptions } from "@tanstack/react-router";
import type { AcaoDoRodape } from "./alunoVinculado";

type DestinoDaAcao = (alunoId: string) => NavigateOptions;

/**
 * Para onde cada ação do treino leva, na tela do aluno com acesso e na do aluno com convite: "criar"
 * (#90), "editar" (#96) e "agendar" (#97).
 */
export const DESTINOS: Record<AcaoDoRodape, DestinoDaAcao> = {
  criar: (alunoId) => ({ to: "/professor/alunos/$alunoId/criar-treino", params: { alunoId } }),
  editar: (alunoId) => ({ to: "/professor/alunos/$alunoId/editar-treino", params: { alunoId } }),
  // O mesmo fluxo de Criar treino, com título e início próprios (regras 77 e 152 (2)).
  agendar: (alunoId) => ({
    to: "/professor/alunos/$alunoId/criar-treino",
    params: { alunoId },
    search: { modo: "agendar" },
  }),
};
