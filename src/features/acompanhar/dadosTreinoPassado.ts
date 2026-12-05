import type { ExercicioDaFicha } from "@/features/aluno/dados";
import type { Medida } from "@/features/treino/medida";
import { erroDaResposta } from "@/lib/erros";
import { supabase } from "@/lib/supabase";
import { lerAlunoAcompanhado, type AlunoAcompanhado } from "./dados";
import { cargaAoFimDoTreino, ultimoDiaDoTreino, type CargaAoFim } from "./treinoPassado";

// Histórico detalhado do treino passado (regra 188), para o aluno e para o professor. Só `select`:
// a RLS do aluno cobre os treinos dele que já começaram, e a do professor os treinos que ele criou
// e as cargas dos exercícios que ele enxerga. Exige conexão (regra 116): sem ela, a rota cai em
// "Sem conexão".

export type ResumoDoTreino = { id: string; nome: string; inicio: string; fim: string };

export type FichaResumida = {
  id: string;
  letra: string;
  nome: string;
  exercicios: number;
  /** Quantas vezes a ficha foi marcada como feita. */
  feitas: number;
};

export type TreinoPassado = ResumoDoTreino & {
  aluno: AlunoAcompanhado;
  semanas: number;
  /** Total de marcações do treino, inclusive de fichas removidas (regra 7). */
  feitos: number;
  fichas: FichaResumida[];
};

export type ExercicioDoTreinoPassado = ExercicioDaFicha & {
  /** Falso quando a RLS esconde o exercício de quem lê (exercício privado de outro professor). */
  visivel: boolean;
  cargaAoFim: CargaAoFim | null;
  cargaAtual: number | null;
};

export type FichaDoTreinoPassado = {
  aluno: AlunoAcompanhado;
  treino: ResumoDoTreino;
  letra: string;
  nome: string;
  exercicios: ExercicioDoTreinoPassado[];
};

/** Início do treino que veio depois (já começado), ou nulo: sem ele, o treino ainda é o ativo. */
async function inicioDoSeguinte(aluno: AlunoAcompanhado, inicio: string) {
  const resposta = await supabase
    .from("workouts")
    .select("start_date")
    .eq("student_id", aluno.id)
    .gt("start_date", inicio)
    .lte("start_date", aluno.hoje)
    .order("start_date", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (resposta.error) throw erroDaResposta(resposta.error);
  return resposta.data?.start_date ?? null;
}

/** O treino passado com as fichas como estavam no fim dele, ou nulo se não for um treino passado. */
export async function treinoPassadoDe(
  aluno: AlunoAcompanhado,
  treinoId: string,
): Promise<TreinoPassado | null> {
  const resposta = await supabase
    .from("workouts")
    .select(
      "id, name, start_date, end_date, weeks, student_id, workout_days(id, letter, name, removed_at, workout_exercises(exercise_id))",
    )
    .eq("id", treinoId)
    .maybeSingle();
  if (resposta.error) throw erroDaResposta(resposta.error);
  const treino = resposta.data;
  if (!treino || treino.student_id !== aluno.id || !treino.end_date) return null;
  if (!(await inicioDoSeguinte(aluno, treino.start_date))) return null;

  const dias = treino.workout_days;
  const marcacoes = dias.length
    ? await supabase
        .from("completions")
        .select("day_id")
        .eq("student_id", aluno.id)
        .in(
          "day_id",
          dias.map((d) => d.id),
        )
    : { data: [], error: null };
  if (marcacoes.error) throw erroDaResposta(marcacoes.error);
  const feitasPorDia = new Map<string, number>();
  for (const m of marcacoes.data) feitasPorDia.set(m.day_id, (feitasPorDia.get(m.day_id) ?? 0) + 1);

  return {
    aluno,
    id: treino.id,
    nome: treino.name,
    inicio: treino.start_date,
    fim: treino.end_date,
    semanas: treino.weeks,
    feitos: marcacoes.data.length,
    // Treino passado não se edita: as fichas atuais são as do fim dele, menos as removidas.
    fichas: dias
      .filter((d) => d.removed_at === null)
      .sort((a, b) => a.letter.localeCompare(b.letter))
      .map((d) => ({
        id: d.id,
        letra: d.letter,
        nome: d.name,
        exercicios: d.workout_exercises.length,
        feitas: feitasPorDia.get(d.id) ?? 0,
      })),
  };
}

/** A ficha do treino passado em leitura, com a carga de cada exercício ao fim do treino. */
export async function fichaDoTreinoPassadoDe(
  aluno: AlunoAcompanhado,
  treinoId: string,
  diaId: string,
): Promise<FichaDoTreinoPassado | null> {
  const resposta = await supabase
    .from("workout_days")
    .select(
      "id, letter, name, removed_at, workouts!inner(id, name, start_date, end_date, student_id), workout_exercises(exercise_id, position, sets, reps, rest_seconds, note, exercises(name, measure, load_mode))",
    )
    .eq("id", diaId)
    .maybeSingle();
  if (resposta.error) throw erroDaResposta(resposta.error);
  const dia = resposta.data;
  const treino = dia?.workouts;
  if (!dia || !treino || treino.id !== treinoId || treino.student_id !== aluno.id) return null;
  if (!treino.end_date || dia.removed_at !== null) return null;
  const seguinte = await inicioDoSeguinte(aluno, treino.start_date);
  if (!seguinte) return null;
  const ultimoDia = ultimoDiaDoTreino(seguinte);

  const ids = [...new Set(dia.workout_exercises.map((e) => e.exercise_id))];
  const [historico, atuais] = ids.length
    ? await Promise.all([
        supabase
          .from("load_history")
          .select("exercise_id, kg, edited_at")
          .eq("user_id", aluno.contaId)
          .in("exercise_id", ids),
        supabase
          .from("student_exercise_loads")
          .select("exercise_id, kg")
          .eq("user_id", aluno.contaId)
          .in("exercise_id", ids),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
  if (historico.error) throw erroDaResposta(historico.error);
  if (atuais.error) throw erroDaResposta(atuais.error);

  const registrosDe = new Map<string, { kg: number; editadoEm: string }[]>();
  for (const h of historico.data) {
    const lista = registrosDe.get(h.exercise_id) ?? [];
    lista.push({ kg: Number(h.kg), editadoEm: h.edited_at });
    registrosDe.set(h.exercise_id, lista);
  }
  const atualDe = new Map(atuais.data.map((c) => [c.exercise_id, Number(c.kg)]));

  return {
    aluno,
    treino: { id: treino.id, nome: treino.name, inicio: treino.start_date, fim: treino.end_date },
    letra: dia.letter,
    nome: dia.name,
    exercicios: [...dia.workout_exercises]
      .sort((a, b) => a.position - b.position)
      .map((e) => ({
        exercicioId: e.exercise_id,
        nome: e.exercises?.name ?? "",
        medida: (e.exercises?.measure ?? "reps") as Medida,
        modoDeCarga: (e.exercises?.load_mode ?? "none") as ExercicioDaFicha["modoDeCarga"],
        series: e.sets,
        reps: e.reps,
        descanso: e.rest_seconds,
        observacao: e.note,
        visivel: e.exercises !== null,
        cargaAoFim: cargaAoFimDoTreino(registrosDe.get(e.exercise_id) ?? [], ultimoDia, aluno.fuso),
        cargaAtual: atualDe.get(e.exercise_id) ?? null,
      })),
  };
}

// ---------------------------------------------------------------- Professor

export async function lerTreinoPassado(alunoId: string, treinoId: string, agora = new Date()) {
  const aluno = await lerAlunoAcompanhado(alunoId, agora);
  return aluno ? treinoPassadoDe(aluno, treinoId) : null;
}

export async function lerFichaDoTreinoPassado(
  alunoId: string,
  treinoId: string,
  diaId: string,
  agora = new Date(),
) {
  const aluno = await lerAlunoAcompanhado(alunoId, agora);
  return aluno ? fichaDoTreinoPassadoDe(aluno, treinoId, diaId) : null;
}
