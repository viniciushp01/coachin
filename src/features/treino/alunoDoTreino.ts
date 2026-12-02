import { acoesDoRodape, lerFuso } from "@/features/alunos/alunoVinculado";
import { conviteDaLista, type SemAcesso } from "@/features/alunos/conviteDoAluno";
import { hojeDoAluno } from "@/lib/diaDoAluno";
import { erroDaResposta } from "@/lib/erros";
import { supabase } from "@/lib/supabase";
import type { TreinoAtual } from "./trocaDoTreino";

export type AlunoDoTreino = {
  id: string;
  nome: string;
  /** Hoje no fuso do aluno: o mínimo do início do treino (regras 3 e 115). */
  hoje: string;
  /** Lido antes de salvar: decide os textos do "anterior" (regra 150 (1)). */
  temTreinoAtual: boolean;
  /**
   * O treino ativo, para sugerir o início e perguntar antes de trocar (regras 152 (2) e 187); nulo
   * sem treino ativo.
   */
  treinoAtual?: TreinoAtual | null;
  /** Estado do convite de quem ainda não aceitou (regras 122 e 153); nulo se já tem acesso. */
  convite: SemAcesso | null;
  /** E-mail do cadastro: decide o "Convite gerado" depois de "Enviar convite agora" (regra 164). */
  email?: string | null;
};

/** Criar treino (sem treino ativo) ou Agendar novo treino (com ativo, regra 77). */
export type ModoDeCriar = "criar" | "agendar";

/** O treino ativo da linha da Lista, no formato da troca (regra 187). */
export function treinoAtualDaLinha(linha: {
  current_workout_id: string | null;
  current_end_date?: string | null;
  current_concluded?: boolean | null;
}): TreinoAtual | null {
  if (!linha.current_workout_id || !linha.current_end_date) return null;
  return { fim: linha.current_end_date, concluido: Boolean(linha.current_concluded) };
}

/**
 * O aluno para quem se monta o treino. Nulo se o rodapé da tela dele não oferece a ação: "Criar
 * treino" sem treino ativo, "Agendar novo treino" com ativo e sem agendado (regras 68, 77 e 106);
 * aluno com convite também (regras 122 e 153).
 */
export async function lerAlunoDoTreino(
  alunoId: string,
  agora = new Date(),
  modo: ModoDeCriar = "criar",
): Promise<AlunoDoTreino | null> {
  const resposta = await supabase
    .from("teacher_student_list")
    .select(
      "user_id, name, email, link_status, list_status, current_workout_id, current_end_date, current_concluded, scheduled_workout_id",
    )
    .eq("student_id", alunoId)
    .neq("link_status", "archived")
    .maybeSingle();
  if (resposta.error) throw erroDaResposta(resposta.error);
  const aluno = resposta.data;
  if (!aluno) return null;

  const temTreinoAtual = aluno.current_workout_id !== null;
  const acoes = acoesDoRodape({
    ativo: temTreinoAtual,
    agendado: aluno.scheduled_workout_id !== null,
  });
  if (!acoes.includes(modo)) return null;

  return {
    id: alunoId,
    nome: aluno.name ?? "",
    hoje: hojeDoAluno(await lerFuso(aluno.user_id), agora),
    temTreinoAtual,
    treinoAtual: treinoAtualDaLinha(aluno),
    convite: aluno.link_status === "invited" ? conviteDaLista(aluno.list_status) : null,
    email: aluno.email,
  };
}
