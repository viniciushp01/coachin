import { hojeDoAluno, progressoDoTreino, semanaDoTreino } from "@/lib/diaDoAluno";
import { erroDaResposta } from "@/lib/erros";
import { plural } from "@/lib/listas";
import { supabase } from "@/lib/supabase";
import { lerAlunoComConvite } from "./alunosComConvite";
import type { AlunoComConvite } from "./conviteDoAluno";
import { diaEMes, type StatusDoAluno } from "./listaDeAlunos";

/** O que o rodapé da tela do aluno pode oferecer. */
export type AcaoDoRodape = "editar" | "agendar" | "criar";

/**
 * As ações do rodapé (regras 68, 77 e 106). O treino agendado manda: sem "Criar treino" e sem
 * "Agendar novo treino".
 */
export function acoesDoRodape(treinos: { ativo: boolean; agendado: boolean }): AcaoDoRodape[] {
  if (treinos.agendado) return treinos.ativo ? ["editar"] : [];
  if (!treinos.ativo) return ["criar"];
  return ["editar", "agendar"];
}

export type TreinoDoCartao = {
  nome: string;
  situacao: string;
  progresso: number;
  feitos: number;
  inicio: string;
  fim: string;
};

/** O treino agendado, que só o professor vê até começar (regras 2 e 75). */
export type TreinoAgendado = { id: string; nome: string; inicio: string };

export type AlunoVinculado = {
  id: string;
  nome: string;
  status: StatusDoAluno;
  treino: TreinoDoCartao | null;
  agendado: TreinoAgendado | null;
  acoes: AcaoDoRodape[];
  /** Dia da última atualização do perfil ("aaaa-mm-dd", fuso do aluno); nulo se ainda não preencheu. */
  perfilAtualizadoEm: string | null;
  /** Treinos já encerrados, para o atalho do Histórico (regra 68). */
  treinosAnteriores: number;
  /** Data do último exame confirmado ("aaaa-mm-dd"); nulo se o aluno ainda não tem (regra 181). */
  ultimaAvaliacao: string | null;
};

/** Aluno arquivado pelo professor (regra 189): sem acesso ao treino, só "Reativar aluno". */
export type AlunoArquivado = {
  id: string;
  nome: string;
  email: string | null;
  /** Quando foi arquivado (data e hora). */
  arquivadoEm: string | null;
};

export type TelaDoAluno =
  | { tela: "convite"; dados: AlunoComConvite }
  | { tela: "vinculado"; dados: AlunoVinculado }
  | { tela: "arquivado"; dados: AlunoArquivado };

/** O fuso do aluno; sem conta, não há perfil para ler. */
export async function lerFuso(contaId: string | null) {
  if (!contaId) return null;
  const perfil = await supabase.from("profiles").select("timezone").eq("id", contaId).maybeSingle();
  if (perfil.error) throw erroDaResposta(perfil.error);
  return perfil.data?.timezone ?? null;
}

async function contarTreinosFeitos(treinoId: string) {
  const feitos = await supabase
    .from("completions")
    .select("id", { count: "exact", head: true })
    .eq("workout_id", treinoId);
  if (feitos.error) throw erroDaResposta(feitos.error);
  return feitos.count ?? 0;
}

/**
 * A tela de um aluno da Lista, escolhida pelo status do vínculo. Nula se o aluno não existe para
 * este professor (RLS, que esconde também o arquivado por troca de professor) ou tem um convite
 * que o professor não vê (regra 55). Arquivado pelo professor: a tela de reativar (regra 189).
 */
export async function lerTelaDoAluno(
  alunoId: string,
  agora = new Date(),
): Promise<TelaDoAluno | null> {
  const resposta = await supabase
    .from("teacher_student_list")
    .select(
      "student_id, user_id, name, email, link_status, list_status, archived_at, current_workout_id, current_workout_name, current_start_date, current_end_date, current_concluded, scheduled_workout_id, scheduled_start_date",
    )
    .eq("student_id", alunoId)
    .maybeSingle();
  if (resposta.error) throw erroDaResposta(resposta.error);
  const aluno = resposta.data;
  if (!aluno) return null;

  if (aluno.link_status === "archived") {
    return {
      tela: "arquivado",
      dados: {
        id: alunoId,
        nome: aluno.name ?? "",
        email: aluno.email,
        arquivadoEm: aluno.archived_at,
      },
    };
  }

  const convite = aluno.link_status === "invited";
  if (convite) {
    const dados = await lerAlunoComConvite(alunoId, agora);
    if (!dados) return null;
    // O treino montado antes do aceite aparece abaixo do convite (regras 122 e 153).
    const { cartao, agendado } = await lerCartaoDoTreino(aluno, agora, true);
    const acoes = acoesDoRodape({ ativo: cartao !== null, agendado: agendado !== null });
    return { tela: "convite", dados: { ...dados, treino: { cartao, agendado, acoes } } };
  }

  const fuso = await lerFuso(aluno.user_id);
  const { cartao: treino, agendado } = await lerCartaoDoTreino(aluno, agora, false, fuso);
  const { perfilAtualizadoEm, treinosAnteriores, ultimaAvaliacao } =
    await lerResumoDoAcompanhamento(alunoId, aluno.user_id, fuso, agora);
  return {
    tela: "vinculado",
    dados: {
      id: alunoId,
      nome: aluno.name ?? "",
      status: aluno.list_status as StatusDoAluno,
      treino,
      agendado,
      acoes: acoesDoRodape({ ativo: treino !== null, agendado: agendado !== null }),
      perfilAtualizadoEm,
      treinosAnteriores,
      ultimaAvaliacao,
    },
  };
}

/**
 * O que os atalhos de Perfil e Histórico mostram (regra 68): quando o aluno atualizou o perfil e
 * quantos treinos já terminaram (os que começaram, menos o ativo) e a data do último exame (regra 181).
 */
async function lerResumoDoAcompanhamento(
  alunoId: string,
  contaId: string | null,
  fuso: string | null,
  agora: Date,
) {
  const hoje = hojeDoAluno(fuso, agora);
  const [perfil, treinos, avaliacao] = await Promise.all([
    contaId
      ? supabase
          .from("student_profiles")
          .select("updated_at, completed_at")
          .eq("user_id", contaId)
          .maybeSingle()
      : { data: null, error: null },
    supabase
      .from("workouts")
      .select("id", { count: "exact", head: true })
      .eq("student_id", alunoId)
      .lte("start_date", hoje),
    contaId
      ? supabase
          .from("avaliacoes")
          .select("data_exame")
          .eq("aluno_id", contaId)
          .eq("status", "confirmada")
          .order("data_exame", { ascending: false })
          .limit(1)
          .maybeSingle()
      : { data: null, error: null },
  ]);
  if (perfil.error) throw erroDaResposta(perfil.error);
  if (treinos.error) throw erroDaResposta(treinos.error);
  if (avaliacao.error) throw erroDaResposta(avaliacao.error);
  const atualizado = perfil.data?.completed_at ? perfil.data.updated_at : null;
  return {
    perfilAtualizadoEm: atualizado ? hojeDoAluno(fuso, new Date(atualizado)) : null,
    treinosAnteriores: Math.max((treinos.count ?? 0) - 1, 0),
    ultimaAvaliacao: avaliacao.data?.data_exame ?? null,
  };
}

type LinhaDoTreino = {
  user_id: string | null;
  current_workout_id: string | null;
  current_workout_name: string | null;
  current_start_date: string | null;
  current_end_date: string | null;
  current_concluded: boolean | null;
  scheduled_workout_id: string | null;
  scheduled_start_date?: string | null;
};

/** Nome e início do agendado, para o aviso "Próximo treino agendado" (regra 75). */
async function lerAgendado(aluno: LinhaDoTreino): Promise<TreinoAgendado | null> {
  const { scheduled_workout_id: id, scheduled_start_date: inicio } = aluno;
  if (!id || !inicio) return null;
  const treino = await supabase.from("workouts").select("name").eq("id", id).maybeSingle();
  if (treino.error) throw erroDaResposta(treino.error);
  return { id, nome: treino.data?.name ?? "", inicio };
}

/**
 * O cartão do treino ativo e o agendado, se houver. Antes do aceite não há conta, então não há fuso
 * (vale São Paulo, regra 122) nem treino feito (marcação só depois do aceite, regra 79).
 */
async function lerCartaoDoTreino(
  aluno: LinhaDoTreino,
  agora: Date,
  semConta: boolean,
  fuso: string | null = null,
) {
  const { current_workout_id: treinoId, current_start_date: inicio, current_end_date: fim } = aluno;
  const agendado = await lerAgendado(aluno);
  let cartao: TreinoDoCartao | null = null;
  if (treinoId && inicio && fim) {
    const feitos = semConta ? 0 : await contarTreinosFeitos(treinoId);
    const hoje = hojeDoAluno(fuso, agora);
    const semana = semanaDoTreino(inicio, fim, hoje);
    cartao = {
      nome: aluno.current_workout_name ?? "",
      situacao: semConta
        ? plural(semana.total, "semana", "semanas")
        : aluno.current_concluded
          ? "Treino concluído"
          : `Semana ${semana.atual} de ${semana.total}`,
      progresso: semConta ? 0 : aluno.current_concluded ? 1 : progressoDoTreino(inicio, fim, hoje),
      feitos,
      inicio: diaEMes(inicio),
      fim: diaEMes(fim),
    };
  }
  return { cartao, agendado };
}
