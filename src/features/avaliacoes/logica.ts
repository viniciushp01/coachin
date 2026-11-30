// Regras puras das avaliações físicas (regras 178 a 186): formatação, leitura dos campos digitados,
// escolha do exame base e textos do comparativo. Sem acesso ao banco.

export type Medida = {
  valor: number;
  unidade: string;
  origem: "lido" | "calculado" | "digitado";
  faixaMin: number | null;
  faixaMax: number | null;
  escala: string | null;
};

export type Avaliacao = {
  id: string;
  /** "aaaa-mm-dd". */
  data: string;
  aparelho: string | null;
  /** Instante da confirmação; desempata exames do mesmo dia. */
  confirmadaEm: string;
  medidas: Record<string, Medida>;
};

/** Do mais recente ao mais antigo: data do exame e depois a hora da confirmação (regra 186). */
export function ordenarDoMaisRecente(lista: Avaliacao[]): Avaliacao[] {
  return [...lista].sort(
    (a, b) => b.data.localeCompare(a.data) || b.confirmadaEm.localeCompare(a.confirmadaEm),
  );
}

/** Os exames anteriores ao atual, do mais recente ao mais antigo (candidatos a exame base). */
export function anterioresA(listaOrdenada: Avaliacao[], atualId: string): Avaliacao[] {
  const i = listaOrdenada.findIndex((a) => a.id === atualId);
  return i < 0 ? [] : listaOrdenada.slice(i + 1);
}

/** O exame base ao abrir o comparativo: o primeiro exame do aluno (regra 186), se for anterior. */
export function exameBasePadrao(listaOrdenada: Avaliacao[], atualId: string): Avaliacao | null {
  const anteriores = anterioresA(listaOrdenada, atualId);
  return anteriores[anteriores.length - 1] ?? null;
}

// ------------------------------------------------------------------ Textos

export const numeroEmTexto = (n: number, casas: number) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** "2026-09-14" → "14/09/2026". */
export const dataEmTexto = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
/** "2026-09-14" → "14/09". */
export const diaEMesEmTexto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

type Definicao = { rotulo: string; casas: number; unidade: string };

/** Como cada medida aparece (rótulo, casas decimais e unidade mostrada). */
export const DEFINICOES: Record<string, Definicao> = {
  peso_kg: { rotulo: "Peso", casas: 1, unidade: "kg" },
  imc: { rotulo: "IMC", casas: 1, unidade: "" },
  gordura_pct: { rotulo: "Gordura", casas: 1, unidade: "%" },
  musculo_esqueletico_kg: { rotulo: "Músculo esquelético", casas: 1, unidade: "kg" },
  musculo_total_kg: { rotulo: "Músculo total", casas: 1, unidade: "kg" },
  massa_gordura_kg: { rotulo: "Massa de gordura", casas: 1, unidade: "kg" },
  massa_magra_kg: { rotulo: "Massa magra", casas: 1, unidade: "kg" },
  agua_total_l: { rotulo: "Água corporal total", casas: 1, unidade: "L" },
  agua_pct: { rotulo: "Água corporal", casas: 1, unidade: "%" },
  proteina_kg: { rotulo: "Proteína", casas: 1, unidade: "kg" },
  minerais_kg: { rotulo: "Minerais", casas: 1, unidade: "kg" },
  tmb_kcal: { rotulo: "Taxa metabólica basal", casas: 0, unidade: "kcal" },
  gordura_visceral: { rotulo: "Gordura visceral", casas: 0, unidade: "" },
  rcq: { rotulo: "Relação cintura-quadril", casas: 2, unidade: "" },
  grau_obesidade_pct: { rotulo: "Grau de obesidade", casas: 0, unidade: "%" },
  pontuacao: { rotulo: "Pontuação do aparelho", casas: 0, unidade: "pontos" },
  peso_ideal_kg: { rotulo: "Peso ideal", casas: 1, unidade: "kg" },
  controle_peso_kg: { rotulo: "Controle de peso", casas: 1, unidade: "kg" },
  controle_gordura_kg: { rotulo: "Controle de gordura", casas: 1, unidade: "kg" },
  controle_muscular_kg: { rotulo: "Controle muscular", casas: 1, unidade: "kg" },
};

/** Valor de uma medida com a unidade ("30,8 L", "35,2%", "Nível 10", "1.281 kcal"). */
export function medidaEmTexto(metrica: string, m: Medida): string {
  const d = DEFINICOES[metrica];
  const n = numeroEmTexto(m.valor, d?.casas ?? 1);
  if (metrica === "gordura_visceral") return `Nível ${n}`;
  const unidade = d?.unidade ?? "";
  if (unidade === "%") return `${n}%`;
  return unidade ? `${n} ${unidade}` : n;
}

export type SituacaoNaFaixa = "na" | "acima" | "abaixo";

/** Onde o valor cai na faixa de referência do próprio aparelho; nulo sem faixa completa. */
export function situacaoNaFaixa(m: Medida): SituacaoNaFaixa | null {
  if (m.faixaMin === null || m.faixaMax === null) return null;
  if (m.valor > m.faixaMax) return "acima";
  if (m.valor < m.faixaMin) return "abaixo";
  return "na";
}

export const TEXTO_DA_FAIXA: Record<SituacaoNaFaixa, string> = {
  na: "Na faixa",
  acima: "Acima da faixa",
  abaixo: "Abaixo da faixa",
};

export function faixaEmTexto(metrica: string, m: Medida): string | null {
  if (m.faixaMin === null || m.faixaMax === null) return null;
  const casas = DEFINICOES[metrica]?.casas ?? 1;
  return `Faixa ${numeroEmTexto(m.faixaMin, casas)} a ${numeroEmTexto(m.faixaMax, casas)}`;
}

// ------------------------------------------------------------------ Comparativo (regras 183 e 186)

/** Seta e tamanho da mudança, sem julgamento: "↓ 2,8", "↑ 0,8" ou só "0,0" quando não mudou. */
export function variacaoEmTexto(variacao: number, casas: number): string {
  const arredondado = Number(Math.abs(variacao).toFixed(casas));
  if (arredondado === 0) return numeroEmTexto(0, casas);
  return `${variacao < 0 ? "↓" : "↑"} ${numeroEmTexto(arredondado, casas)}`;
}

/** Variação em kg para os rótulos do gráfico: "+0,1", "−1,3" (sinal de menos de verdade), "0,0". */
export function variacaoComSinal(variacao: number, casas = 1): string {
  const arredondado = Number(Math.abs(variacao).toFixed(casas));
  if (arredondado === 0) return numeroEmTexto(0, casas);
  return `${variacao < 0 ? "−" : "+"}${numeroEmTexto(arredondado, casas)}`;
}

/** As 8 medidas da tabela do comparativo, na ordem da regra 186. */
export const MEDIDAS_DO_COMPARATIVO: Record<string, { rotulo: string; casas: number }> = {
  gordura_pct: { rotulo: "Gordura (%)", casas: 1 },
  musculo_esqueletico_kg: { rotulo: "Músculo esquelético (kg)", casas: 1 },
  massa_gordura_kg: { rotulo: "Massa de gordura (kg)", casas: 1 },
  massa_magra_kg: { rotulo: "Massa magra (kg)", casas: 1 },
  peso_kg: { rotulo: "Peso (kg)", casas: 1 },
  agua_pct: { rotulo: "Água corporal (%)", casas: 1 },
  tmb_kcal: { rotulo: "TMB (kcal)", casas: 0 },
  gordura_visceral: { rotulo: "Gordura visceral", casas: 0 },
};

// ------------------------------------------------------------------ Digitar valores (regras 180 e 182)

export type CampoDoFormulario = {
  metrica: string;
  rotulo: string;
  /** Limites plausíveis do catálogo (migration 0019, `avaliacao_metricas`); o banco confere de novo. */
  min: number;
  max: number;
  /** Aceita sinal negativo (os controles do aparelho). */
  negativo?: boolean;
};

export const CAMPOS_PRINCIPAIS: CampoDoFormulario[] = [
  { metrica: "peso_kg", rotulo: "Peso (kg)", min: 20, max: 300 },
  { metrica: "gordura_pct", rotulo: "Gordura (%)", min: 3, max: 70 },
  { metrica: "musculo_esqueletico_kg", rotulo: "Músculo esquelético (kg)", min: 5, max: 80 },
  { metrica: "massa_gordura_kg", rotulo: "Massa de gordura (kg)", min: 1, max: 200 },
  { metrica: "agua_total_l", rotulo: "Água total (L)", min: 5, max: 100 },
];

export const CAMPOS_OUTROS: CampoDoFormulario[] = [
  { metrica: "tmb_kcal", rotulo: "TMB (kcal)", min: 500, max: 4000 },
  { metrica: "gordura_visceral", rotulo: "Gordura visceral (nível)", min: 0, max: 300 },
];

export const CAMPOS_EXTRAS: CampoDoFormulario[] = [
  { metrica: "imc", rotulo: "IMC", min: 8, max: 80 },
  { metrica: "proteina_kg", rotulo: "Proteína (kg)", min: 1, max: 30 },
  { metrica: "minerais_kg", rotulo: "Minerais (kg)", min: 0.5, max: 10 },
  { metrica: "rcq", rotulo: "Relação cintura-quadril", min: 0.4, max: 2 },
  { metrica: "grau_obesidade_pct", rotulo: "Grau de obesidade (%)", min: 30, max: 300 },
  { metrica: "pontuacao", rotulo: "Pontuação do aparelho", min: 0, max: 150 },
  { metrica: "peso_ideal_kg", rotulo: "Peso ideal (kg)", min: 20, max: 300 },
  {
    metrica: "controle_peso_kg",
    rotulo: "Controle de peso (kg)",
    min: -150,
    max: 150,
    negativo: true,
  },
  {
    metrica: "controle_gordura_kg",
    rotulo: "Controle de gordura (kg)",
    min: -150,
    max: 150,
    negativo: true,
  },
  {
    metrica: "controle_muscular_kg",
    rotulo: "Controle muscular (kg)",
    min: -50,
    max: 50,
    negativo: true,
  },
  {
    metrica: "massa_magra_braco_dir_kg",
    rotulo: "Massa magra · braço dir. (kg)",
    min: 0.1,
    max: 60,
  },
  {
    metrica: "massa_magra_braco_esq_kg",
    rotulo: "Massa magra · braço esq. (kg)",
    min: 0.1,
    max: 60,
  },
  { metrica: "massa_magra_tronco_kg", rotulo: "Massa magra · tronco (kg)", min: 0.1, max: 60 },
  {
    metrica: "massa_magra_perna_dir_kg",
    rotulo: "Massa magra · perna dir. (kg)",
    min: 0.1,
    max: 60,
  },
  {
    metrica: "massa_magra_perna_esq_kg",
    rotulo: "Massa magra · perna esq. (kg)",
    min: 0.1,
    max: 60,
  },
  { metrica: "gordura_braco_dir_kg", rotulo: "Gordura · braço dir. (kg)", min: 0, max: 60 },
  { metrica: "gordura_braco_esq_kg", rotulo: "Gordura · braço esq. (kg)", min: 0, max: 60 },
  { metrica: "gordura_tronco_kg", rotulo: "Gordura · tronco (kg)", min: 0, max: 60 },
  { metrica: "gordura_perna_dir_kg", rotulo: "Gordura · perna dir. (kg)", min: 0, max: 60 },
  { metrica: "gordura_perna_esq_kg", rotulo: "Gordura · perna esq. (kg)", min: 0, max: 60 },
];

/** "65,1", "65.1" ou "−3,2" → número; nulo se não for um número comum (até 3 casas, como o banco). */
export function lerNumero(texto: string, negativo = false): number | null {
  const limpo = texto.trim().replace("−", "-").replace(",", ".");
  const padrao = negativo ? /^-?\d+(\.\d{1,3})?$/ : /^\d+(\.\d{1,3})?$/;
  if (!padrao.test(limpo)) return null;
  return Number(limpo);
}

export type ErrosDoFormulario = Record<string, string>;

export const ERRO_DE_NUMERO = "Confira o valor.";
export const ERRO_DE_PESO = "Informe o peso do exame.";
export const ERRO_DE_DATA = "Informe a data do exame.";
export const ERRO_DE_DATA_FUTURA = "Confira a data do exame.";

/**
 * Confere os campos digitados e monta a lista de medidas que o banco recebe (`criar_avaliacao_manual`).
 * Campo vazio fica de fora (medida ausente fica vazia, regra 182); o peso é obrigatório. Massa magra
 * e % de água não são digitadas: o banco calcula.
 */
export function montarMedidas(
  valores: Record<string, string>,
  campos: CampoDoFormulario[],
): { medidas: { metrica: string; valor: number }[]; erros: ErrosDoFormulario } {
  const medidas: { metrica: string; valor: number }[] = [];
  const erros: ErrosDoFormulario = {};
  for (const campo of campos) {
    const texto = (valores[campo.metrica] ?? "").trim();
    if (texto === "") {
      if (campo.metrica === "peso_kg") erros[campo.metrica] = ERRO_DE_PESO;
      continue;
    }
    const n = lerNumero(texto, campo.negativo);
    if (n === null || n < campo.min || n > campo.max) erros[campo.metrica] = ERRO_DE_NUMERO;
    else medidas.push({ metrica: campo.metrica, valor: n });
  }
  // Gordura igual ou maior que o peso deixaria a massa magra calculada sem sentido.
  const peso = medidas.find((m) => m.metrica === "peso_kg")?.valor;
  const gordura = medidas.find((m) => m.metrica === "massa_gordura_kg")?.valor;
  if (peso !== undefined && gordura !== undefined && gordura >= peso) {
    erros["massa_gordura_kg"] = ERRO_DE_NUMERO;
  }
  return { medidas, erros };
}

// ------------------------------------------------------------------ Corpo por região (regra 182)

export type ModoDoCorpo = "magra" | "gordura";

export const REGIOES = [
  { id: "braco_dir", rotulo: "Braço dir." },
  { id: "braco_esq", rotulo: "Braço esq." },
  { id: "tronco", rotulo: "Tronco" },
  { id: "perna_dir", rotulo: "Perna dir." },
  { id: "perna_esq", rotulo: "Perna esq." },
] as const;

export type IdDaRegiao = (typeof REGIOES)[number]["id"];

/** A chave da medida de cada região, por modo (catálogo da migration 0019). */
export const METRICA_DA_REGIAO: Record<ModoDoCorpo, Record<IdDaRegiao, string>> = {
  magra: {
    braco_dir: "massa_magra_braco_dir_kg",
    braco_esq: "massa_magra_braco_esq_kg",
    tronco: "massa_magra_tronco_kg",
    perna_dir: "massa_magra_perna_dir_kg",
    perna_esq: "massa_magra_perna_esq_kg",
  },
  gordura: {
    braco_dir: "gordura_braco_dir_kg",
    braco_esq: "gordura_braco_esq_kg",
    tronco: "gordura_tronco_kg",
    perna_dir: "gordura_perna_dir_kg",
    perna_esq: "gordura_perna_esq_kg",
  },
};

/** Marcas do eixo vertical: de 3 a 6 números redondos que cobrem [min, max]. */
export function marcasDoEixo(min: number, max: number): number[] {
  const alvo = Math.max(max - min, 1);
  const passo = [0.5, 1, 2, 5, 10, 20].find((p) => alvo / p <= 5) ?? 20;
  const marcas: number[] = [];
  for (let v = Math.floor(min / passo) * passo; ; v += passo) {
    marcas.push(Number(v.toFixed(2)));
    if (v >= max - 1e-9) break;
  }
  if (marcas.length < 2) marcas.push((marcas[0] ?? 0) + passo);
  return marcas;
}
