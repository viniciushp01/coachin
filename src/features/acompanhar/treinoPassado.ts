import type { ExercicioDaFicha } from "@/features/aluno/dados";
import { textoDaCarga } from "@/features/aluno/logica";
import { diaEMes } from "@/features/alunos/listaDeAlunos";
import { plural } from "@/lib/listas";
import { diaNoFuso } from "./logica";

// Histórico detalhado do treino passado (regra 188): lógica pura. Datas "aaaa-mm-dd" no fuso do
// aluno (regra 115); instantes do banco (`edited_at`) em ISO, convertidos aqui.

/**
 * O último dia em que um treino passado esteve ativo: a véspera do início do seguinte. O treino
 * segue ativo depois da data de fim até o próximo começar (regras 43 e 110), e o próximo pode
 * começar antes dela (regra 187).
 */
export function ultimoDiaDoTreino(inicioDoSeguinte: string) {
  const [ano, mes, dia] = inicioDoSeguinte.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(ano, mes - 1, dia - 1)).toISOString().slice(0, 10);
}

export type CargaAoFim = { kg: number; dia: string };

/**
 * A carga do exercício ao fim do treino: a última edição (regra 28) feita até `ultimoDia`, no fuso
 * do aluno. Nula quando não houve edição até lá.
 */
export function cargaAoFimDoTreino(
  registros: { kg: number; editadoEm: string }[],
  ultimoDia: string,
  fuso: string | null | undefined,
): CargaAoFim | null {
  let achada: { kg: number; editadoEm: string; dia: string } | null = null;
  for (const r of registros) {
    const dia = diaNoFuso(r.editadoEm, fuso);
    if (dia > ultimoDia) continue;
    if (!achada || Date.parse(r.editadoEm) > Date.parse(achada.editadoEm)) {
      achada = { ...r, dia };
    }
  }
  return achada && { kg: achada.kg, dia: achada.dia };
}

/** "Hoje: 55 kg" quando a carga atual difere da do fim do treino; nulo se igual ou faltar uma. */
export function chipDeHoje(atual: number | null, aoFim: CargaAoFim | null) {
  if (atual === null || !aoFim || atual === aoFim.kg) return null;
  return `Hoje: ${textoDaCarga(atual)} kg`;
}

/**
 * Se o exercício mostra o bloco de carga: só os modos sim e opcional (regra 123), e só quando quem
 * lê enxerga o exercício (a RLS esconde do professor os exercícios privados de outro professor, e
 * com eles as cargas).
 */
export const exercicioComCarga = (e: {
  visivel: boolean;
  modoDeCarga: ExercicioDaFicha["modoDeCarga"];
}) => e.visivel && e.modoDeCarga !== "none";

/** "10/08 – 04/10 · 8 semanas · 24 treinos feitos". */
export function textoDoTreinoPassado(inicio: string, fim: string, semanas: number, feitos: number) {
  const treinos =
    feitos === 0 ? "nenhum treino feito" : plural(feitos, "treino feito", "treinos feitos");
  return `${diaEMes(inicio)} – ${diaEMes(fim)} · ${plural(semanas, "semana", "semanas")} · ${treinos}`;
}

/** "Feita 9 vezes", "Feita 1 vez" ou "Não foi feita". */
export const vezesFeita = (n: number) =>
  n === 0 ? "Não foi feita" : `Feita ${plural(n, "vez", "vezes")}`;
