import {
  lerAlunoAcompanhado,
  lerAlunoLogado,
  type AlunoAcompanhado,
} from "@/features/acompanhar/dados";
import { ErroApp, erroDaResposta } from "@/lib/erros";
import { rpc } from "@/lib/rpc";
import { supabase } from "@/lib/supabase";
import { ordenarDoMaisRecente, type Avaliacao, type Medida } from "./logica";

// Leituras e escrita das avaliações físicas (regras 178 a 186). O aluno lê os exames dele; o
// professor lê só os confirmados de aluno ativo (RLS, regra 181). A escrita é só a
// `criar_avaliacao_manual`, pelo `rpc()`: o aluno digita e o exame já nasce confirmado (regra 180).
// O envio por IA (`reservar_leitura_avaliacao`, `criar_rascunho_avaliacao`) não é usado, ver
// `src/lib/avaliacoes.ts`.

type LinhaDaMedida = {
  metrica: string;
  valor: number;
  unidade: string;
  origem_valor: string;
  faixa_min: number | null;
  faixa_max: number | null;
  escala: string | null;
};

type LinhaDaAvaliacao = {
  id: string;
  data_exame: string | null;
  aparelho: string | null;
  confirmado_em: string | null;
  avaliacao_medidas: LinhaDaMedida[];
};

const COLUNAS =
  "id, data_exame, aparelho, confirmado_em, avaliacao_medidas(metrica, valor, unidade, origem_valor, faixa_min, faixa_max, escala)";

export function daLinha(linha: LinhaDaAvaliacao): Avaliacao {
  const medidas: Record<string, Medida> = {};
  for (const m of linha.avaliacao_medidas) {
    medidas[m.metrica] = {
      valor: Number(m.valor),
      unidade: m.unidade,
      origem: m.origem_valor as Medida["origem"],
      faixaMin: m.faixa_min === null ? null : Number(m.faixa_min),
      faixaMax: m.faixa_max === null ? null : Number(m.faixa_max),
      escala: m.escala,
    };
  }
  return {
    id: linha.id,
    data: linha.data_exame ?? "",
    aparelho: linha.aparelho,
    confirmadaEm: linha.confirmado_em ?? "",
    medidas,
  };
}

/** Os exames confirmados de uma conta de aluno, do mais recente ao mais antigo. */
async function confirmadasDe(contaId: string | null): Promise<Avaliacao[]> {
  let consulta = supabase.from("avaliacoes").select(COLUNAS).eq("status", "confirmada");
  if (contaId) consulta = consulta.eq("aluno_id", contaId);
  const resposta = await consulta;
  if (resposta.error) throw erroDaResposta(resposta.error);
  return ordenarDoMaisRecente((resposta.data as unknown as LinhaDaAvaliacao[]).map(daLinha));
}

/** Os exames do próprio aluno logado (a RLS já limita ao que é dele). */
export async function lerMinhasAvaliacoes(): Promise<Avaliacao[]> {
  return confirmadasDe(null);
}

export type AvaliacoesDoAluno = { aluno: AlunoAcompanhado; avaliacoes: Avaliacao[] };

/** Os exames confirmados de um aluno do professor; nulo se o aluno não tem acesso ativo. */
export async function lerAvaliacoesDoAluno(alunoId: string): Promise<AvaliacoesDoAluno | null> {
  const aluno = await lerAlunoAcompanhado(alunoId);
  if (!aluno) return null;
  return { aluno, avaliacoes: await confirmadasDe(aluno.contaId) };
}

/** O aluno logado (para a data de hoje no fuso dele), ou erro se a sessão caiu. */
export async function lerHojeDoAluno(): Promise<string> {
  const aluno = await lerAlunoLogado();
  if (!aluno) throw new ErroApp("not_authenticated");
  return aluno.hoje;
}

// ---------------------------------------------------------------- Comparativo

export type LinhaDoComparativo = {
  metrica: string;
  valorBase: number | null;
  valorAtual: number | null;
  variacao: number | null;
};

export type PontoDaSerie = {
  id: string;
  data: string;
  gordura: number | null;
  magra: number | null;
  variacaoGordura: number | null;
  variacaoMagra: number | null;
};

export type Comparativo = {
  linhas: LinhaDoComparativo[];
  aparelhosDiferentes: boolean;
  serie: PontoDaSerie[];
};

const numeroOuNulo = (n: number | null) => (n === null || n === undefined ? null : Number(n));

/** Tabela das 8 medidas e série do gráfico entre o exame base e o atual (regras 183 e 186). */
export async function lerComparativo(baseId: string, atualId: string): Promise<Comparativo> {
  const args = { p_base: baseId, p_atual: atualId };
  const [tabela, serie] = await Promise.all([
    rpc("comparar_avaliacoes", args),
    rpc("serie_avaliacoes", args),
  ]);
  return {
    aparelhosDiferentes: tabela.some((l) => l.aparelhos_diferentes),
    linhas: tabela.map((l) => ({
      metrica: l.metrica,
      valorBase: numeroOuNulo(l.valor_base),
      valorAtual: numeroOuNulo(l.valor_atual),
      variacao: numeroOuNulo(l.variacao),
    })),
    serie: serie.map((p) => ({
      id: p.avaliacao_id,
      data: p.data_exame,
      gordura: numeroOuNulo(p.massa_gordura_kg),
      magra: numeroOuNulo(p.massa_magra_kg),
      variacaoGordura: numeroOuNulo(p.variacao_gordura_kg),
      variacaoMagra: numeroOuNulo(p.variacao_magra_kg),
    })),
  };
}

// ---------------------------------------------------------------- Digitar

/** Salva o exame digitado: já nasce confirmado e não conta no limite de leituras (regras 180 e 184). */
export async function salvarExameDigitado(entrada: {
  data: string;
  aparelho: string;
  medidas: { metrica: string; valor: number }[];
}): Promise<string> {
  return rpc("criar_avaliacao_manual", {
    p_data_exame: entrada.data,
    p_aparelho: entrada.aparelho.trim(),
    p_medidas: entrada.medidas,
  });
}
