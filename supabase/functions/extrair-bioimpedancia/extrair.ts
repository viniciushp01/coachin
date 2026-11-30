/**
 * Lógica pura da Edge Function `extrair-bioimpedancia` (regras 178 a 184): valida o arquivo,
 * reserva a leitura no limite mensal, chama a IA, monta as medidas e cria o rascunho.
 * Nada aqui guarda o arquivo (regra 179) nem escreve o conteúdo do exame em log. Os cálculos
 * (massa magra, % de água) e a validação dos valores ficam no banco: a IA só lê.
 */

/** Tamanho máximo do arquivo. O app já reduz a foto (fatia 3); PDFs de exame têm poucas centenas de KB. */
export const TAMANHO_MAXIMO = 10 * 1024 * 1024;

/** As 30 chaves de `public.avaliacao_metricas` (migration 0019). */
export const METRICAS = [
  "peso_kg",
  "imc",
  "gordura_pct",
  "musculo_esqueletico_kg",
  "musculo_total_kg",
  "massa_gordura_kg",
  "massa_magra_kg",
  "agua_total_l",
  "agua_pct",
  "proteina_kg",
  "minerais_kg",
  "tmb_kcal",
  "gordura_visceral",
  "rcq",
  "grau_obesidade_pct",
  "pontuacao",
  "peso_ideal_kg",
  "controle_peso_kg",
  "controle_gordura_kg",
  "controle_muscular_kg",
  "massa_magra_braco_dir_kg",
  "massa_magra_braco_esq_kg",
  "massa_magra_tronco_kg",
  "massa_magra_perna_dir_kg",
  "massa_magra_perna_esq_kg",
  "gordura_braco_dir_kg",
  "gordura_braco_esq_kg",
  "gordura_tronco_kg",
  "gordura_perna_dir_kg",
  "gordura_perna_esq_kg",
] as const;

export type Metrica = (typeof METRICAS)[number];

export type TipoImagem =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif";
export type Arquivo =
  | { tipo: "pdf"; bytes: Uint8Array }
  | { tipo: "imagem"; mediaType: TipoImagem; bytes: Uint8Array };

/** Códigos de erro que o app traduz (src/lib/erros.ts). */
export class ErroExtracao extends Error {
  constructor(readonly codigo: string, readonly status: number) {
    super(codigo);
  }
}

/** O que a IA devolve (formato fixo por tool use). Ausente = chave nula ou fora da lista. */
export interface LeituraIA {
  data_exame?: string | null;
  aparelho_marca?: string | null;
  aparelho_modelo?: string | null;
  altura_cm?: number | null;
  medidas?:
    | Array<{
      metrica?: string;
      valor?: number | null;
      unidade?: string | null;
      faixa_min?: number | null;
      faixa_max?: number | null;
      escala?: string | null;
    }>
    | null;
}

export interface Medida {
  metrica: Metrica;
  valor: number;
  unidade?: string;
  faixa_min?: number;
  faixa_max?: number;
  escala?: string;
}

export interface ParametrosRascunho {
  p_data_exame: string | null;
  p_aparelho: string | null;
  p_altura_cm: number | null;
  p_medidas: Medida[];
}

/** Entrada da IA: o texto do PDF digital, ou o próprio arquivo (escaneado, foto). */
export type EntradaIA = { texto: string } | { arquivo: Arquivo };

export interface Servicos {
  /** `rpc('reservar_leitura_avaliacao')`; lança o erro do banco (`Error` com o código na mensagem). */
  reservar(): Promise<void>;
  /** Texto do PDF digital (vazio se escaneado). Pode falhar; aí vale o PDF inteiro. */
  textoDoPdf(bytes: Uint8Array): Promise<string>;
  lerExame(entrada: EntradaIA): Promise<LeituraIA>;
  /** `rpc('criar_rascunho_avaliacao', params)`; devolve o id do rascunho. */
  criarRascunho(p: ParametrosRascunho): Promise<string>;
}

const comeca = (b: Uint8Array, ...bytes: number[]) =>
  bytes.every((x, i) => b[i] === x);

/** Confere tamanho e tipo pelos primeiros bytes (o cabeçalho `Content-Type` não basta). */
export function validarArquivo(bytes: Uint8Array): Arquivo {
  if (bytes.length === 0 || bytes.length > TAMANHO_MAXIMO) {
    throw new ErroExtracao("arquivo_invalido", 400);
  }
  if (comeca(bytes, 0x25, 0x50, 0x44, 0x46, 0x2d)) {
    return { tipo: "pdf", bytes }; // %PDF-
  }
  if (comeca(bytes, 0xff, 0xd8, 0xff)) {
    return { tipo: "imagem", mediaType: "image/jpeg", bytes };
  }
  if (comeca(bytes, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    return { tipo: "imagem", mediaType: "image/png", bytes };
  }
  if (comeca(bytes, 0x47, 0x49, 0x46, 0x38)) {
    return { tipo: "imagem", mediaType: "image/gif", bytes };
  }
  // WebP: "RIFF" + 4 bytes de tamanho + "WEBP".
  if (
    comeca(bytes, 0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { tipo: "imagem", mediaType: "image/webp", bytes };
  }
  throw new ErroExtracao("arquivo_invalido", 400);
}

const numero = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;
const texto = (v: unknown, max: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = v.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : undefined;
};

/**
 * Medidas no formato do banco. Medida nula, sem valor numérico, repetida ou fora da lista
 * não entra; só entram faixa e escala que a IA leu. O banco valida e calcula o resto.
 */
export function montarMedidas(leitura: LeituraIA): Medida[] {
  const vistas = new Set<string>();
  const saida: Medida[] = [];
  for (const m of leitura.medidas ?? []) {
    const metrica = (METRICAS as readonly string[]).find((k) =>
      k === m?.metrica
    ) as
      | Metrica
      | undefined;
    const valor = numero(m?.valor);
    if (!metrica || valor === undefined || vistas.has(metrica)) continue;
    vistas.add(metrica);
    const medida: Medida = { metrica, valor };
    const unidade = texto(m.unidade, 20);
    const min = numero(m.faixa_min);
    const max = numero(m.faixa_max);
    const escala = texto(m.escala, 40);
    if (unidade) medida.unidade = unidade;
    if (min !== undefined && max !== undefined && min <= max) {
      medida.faixa_min = min;
      medida.faixa_max = max;
    }
    if (escala) medida.escala = escala;
    saida.push(medida);
  }
  return saida;
}

/** Aparelho = marca e modelo numa linha de até 80 caracteres (limite do banco). */
export function montarAparelho(leitura: LeituraIA): string | null {
  const t = [
    texto(leitura.aparelho_marca, 80),
    texto(leitura.aparelho_modelo, 80),
  ]
    .filter(Boolean).join(" ");
  return t ? t.slice(0, 80) : null;
}

export function montarParametros(leitura: LeituraIA): ParametrosRascunho {
  const data = typeof leitura.data_exame === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(leitura.data_exame)
    ? leitura.data_exame
    : null;
  return {
    p_data_exame: data,
    p_aparelho: montarAparelho(leitura),
    p_altura_cm: numero(leitura.altura_cm) ?? null,
    p_medidas: montarMedidas(leitura),
  };
}

/** Códigos do banco que o app conhece e que passam como vieram. */
const REPASSADOS = [
  "limite_mensal",
  "no_teacher_link",
  "forbidden",
  "not_authenticated",
];
/** O banco recusou o rascunho: para o app, a leitura falhou. */
const RECUSA_DO_RASCUNHO = [
  "medidas_vazias",
  "medida_invalida",
  "metrica_invalida",
];

const STATUS: Record<string, number> = {
  limite_mensal: 429,
  no_teacher_link: 403,
  forbidden: 403,
  not_authenticated: 401,
};

/** Traduz o erro de uma chamada ao banco para o código da função. */
export function erroDoBanco(
  e: unknown,
  recusaViraFalha: boolean,
): ErroExtracao {
  if (e instanceof ErroExtracao) return e;
  const msg = e instanceof Error ? e.message : String(e);
  const achado = REPASSADOS.find((c) => msg.includes(c));
  if (achado) return new ErroExtracao(achado, STATUS[achado]);
  if (recusaViraFalha && RECUSA_DO_RASCUNHO.some((c) => msg.includes(c))) {
    return new ErroExtracao("falha_leitura", 422);
  }
  return new ErroExtracao("erro_desconhecido", 500);
}

/**
 * Ordem: validar o arquivo (sem gastar cota) → reservar a leitura → IA → rascunho.
 * Devolve só o id; o app abre a revisão lendo do banco.
 */
export async function extrairBioimpedancia(
  bytes: Uint8Array,
  s: Servicos,
): Promise<{ avaliacao_id: string }> {
  const arquivo = validarArquivo(bytes);
  try {
    await s.reservar();
  } catch (e) {
    throw erroDoBanco(e, false);
  }

  let leitura: LeituraIA;
  try {
    let entrada: EntradaIA = { arquivo };
    if (arquivo.tipo === "pdf") {
      const t = await s.textoDoPdf(arquivo.bytes).catch(() => "");
      if (t.trim().length > 0) entrada = { texto: t };
    }
    leitura = await s.lerExame(entrada);
  } catch {
    throw new ErroExtracao("falha_leitura", 422);
  }

  const params = montarParametros(leitura);
  if (params.p_medidas.length === 0) {
    throw new ErroExtracao("falha_leitura", 422);
  }

  try {
    return { avaliacao_id: await s.criarRascunho(params) };
  } catch (e) {
    throw erroDoBanco(e, true);
  }
}
