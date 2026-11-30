import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import {
  type EntradaIA,
  ErroExtracao,
  extrairBioimpedancia,
  type LeituraIA,
  METRICAS,
  montarParametros,
  type ParametrosRascunho,
  type Servicos,
  TAMANHO_MAXIMO,
  validarArquivo,
} from "./extrair.ts";

const PDF = new TextEncoder().encode("%PDF-1.7\nconteudo");
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);

const m = (
  metrica: string,
  valor: number,
  unidade: string | null = null,
  faixa_min: number | null = null,
  faixa_max: number | null = null,
  escala: string | null = null,
) => ({ metrica, valor, unidade, faixa_min, faixa_max, escala });

/** O que a IA devolve para o exame de referência (InBody de 14/09/2026, sem o nome da pessoa). */
export const LEITURA_REFERENCIA: LeituraIA = {
  data_exame: "2026-09-14",
  aparelho_marca: "InBody",
  aparelho_modelo: "270",
  altura_cm: 158,
  medidas: [
    m("peso_kg", 65.1, "kg", 44.6, 60.3),
    m("imc", 26.1),
    m("gordura_pct", 35.2, "%"),
    m("musculo_esqueletico_kg", 23, "kg"),
    m("massa_gordura_kg", 22.9, "kg", 10.5, 16.8),
    m("agua_total_l", 30.8, "L", 26.7, 32.6),
    m("proteina_kg", 8.3, "kg", 7.2, 8.7),
    m("minerais_kg", 3.0, "kg", 2.4, 3.0),
    m("tmb_kcal", 1281, "kcal"),
    m("gordura_visceral", 10, null, 1, 9, "nível 1-20"),
    m("rcq", 0.9, null, 0.75, 0.85),
    m("grau_obesidade_pct", 124, "%", 90, 110),
    m("pontuacao", 71),
    m("peso_ideal_kg", 54.8, "kg"),
    m("controle_peso_kg", -10.3, "kg"),
    m("controle_gordura_kg", -10.3, "kg"),
    m("controle_muscular_kg", 0, "kg"),
    m("massa_magra_braco_dir_kg", 2.13, "kg"),
    m("massa_magra_braco_esq_kg", 2.05, "kg"),
    m("massa_magra_tronco_kg", 18.76, "kg"),
    m("massa_magra_perna_dir_kg", 6.11, "kg"),
    m("massa_magra_perna_esq_kg", 5.99, "kg"),
    m("gordura_braco_dir_kg", 1.6, "kg"),
    m("gordura_braco_esq_kg", 1.6, "kg"),
    m("gordura_tronco_kg", 11.7, "kg"),
    m("gordura_perna_dir_kg", 3.4, "kg"),
    m("gordura_perna_esq_kg", 3.4, "kg"),
  ],
};

function servicos(trocas: Partial<Servicos> = {}) {
  const chamadas: string[] = [];
  const s: Servicos = {
    reservar: () => {
      chamadas.push("reservar");
      return Promise.resolve();
    },
    textoDoPdf: () => {
      chamadas.push("texto");
      return Promise.resolve("texto do exame");
    },
    lerExame: (_e: EntradaIA) => {
      chamadas.push("ia");
      return Promise.resolve(LEITURA_REFERENCIA);
    },
    criarRascunho: (_p: ParametrosRascunho) => {
      chamadas.push("rascunho");
      return Promise.resolve("id-1");
    },
    ...trocas,
  };
  return { s, chamadas };
}

async function codigo(p: Promise<unknown>): Promise<string> {
  const e = await assertRejects(() => p, ErroExtracao);
  return e.codigo;
}

Deno.test("exame de referência: parâmetros do rascunho", () => {
  const p = montarParametros(LEITURA_REFERENCIA);
  assertEquals(p.p_data_exame, "2026-09-14");
  assertEquals(p.p_aparelho, "InBody 270");
  assertEquals(p.p_altura_cm, 158);
  assertEquals(p.p_medidas.length, 27);
  // Massa magra e % de água não vêm da IA: o banco calcula (42,2 kg e 47,3 %).
  assert(
    !p.p_medidas.some((x) =>
      x.metrica === "massa_magra_kg" || x.metrica === "agua_pct"
    ),
  );
  assertEquals(p.p_medidas[0], {
    metrica: "peso_kg",
    valor: 65.1,
    unidade: "kg",
    faixa_min: 44.6,
    faixa_max: 60.3,
  });
  assertEquals(p.p_medidas.find((x) => x.metrica === "gordura_visceral"), {
    metrica: "gordura_visceral",
    valor: 10,
    faixa_min: 1,
    faixa_max: 9,
    escala: "nível 1-20",
  });
  assertEquals(
    p.p_medidas.find((x) => x.metrica === "controle_peso_kg")?.valor,
    -10.3,
  );
  assertEquals(
    p.p_medidas.find((x) => x.metrica === "controle_muscular_kg")?.valor,
    0,
  );
  assertEquals(p.p_medidas.find((x) => x.metrica === "imc"), {
    metrica: "imc",
    valor: 26.1,
  });
});

Deno.test("montarMedidas: ignora nulos, repetidos, chaves fora da lista e faixa invertida", () => {
  const p = montarParametros({
    data_exame: "14/09/2026", // formato errado: fica vazio para o aluno preencher
    altura_cm: null,
    medidas: [
      { metrica: "peso_kg", valor: null },
      { metrica: "imc", valor: 26.1 },
      { metrica: "imc", valor: 99 },
      { metrica: "nome_da_pessoa", valor: 1 },
      { metrica: "rcq", valor: 0.9, faixa_min: 0.85, faixa_max: 0.75 },
      { metrica: "pontuacao", valor: Number.NaN },
    ],
  });
  assertEquals(p.p_data_exame, null);
  assertEquals(p.p_aparelho, null);
  assertEquals(p.p_altura_cm, null);
  assertEquals(p.p_medidas, [{ metrica: "imc", valor: 26.1 }, {
    metrica: "rcq",
    valor: 0.9,
  }]);
});

Deno.test("a lista de métricas tem as 30 chaves da migration 0019", async () => {
  const sql = await Deno.readTextFile(
    new URL(
      "../../migrations/20261130120000_avaliacoes_fisicas.sql",
      import.meta.url,
    ),
  ).catch(() => "");
  assertEquals(METRICAS.length, 30);
  if (sql) { for (const k of METRICAS) assert(sql.includes(`('${k}'`), k); }
});

Deno.test("validarArquivo: PDF e imagens pelos primeiros bytes", () => {
  assertEquals(validarArquivo(PDF).tipo, "pdf");
  assertEquals(validarArquivo(JPEG).tipo, "imagem");
  const png = new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    0,
  ]);
  assertEquals(validarArquivo(png), {
    tipo: "imagem",
    mediaType: "image/png",
    bytes: png,
  });
  const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
  assertEquals(validarArquivo(webp).tipo, "imagem");
});

Deno.test("arquivo inválido devolve arquivo_invalido sem gastar cota", async () => {
  const casos: Uint8Array[] = [
    new Uint8Array(0),
    new TextEncoder().encode("texto qualquer"),
    new TextEncoder().encode("<html>%PDF-</html>"),
    new Uint8Array(TAMANHO_MAXIMO + 1).fill(0x25),
    Object.assign(new Uint8Array(TAMANHO_MAXIMO + 1), {
      0: 0xff,
      1: 0xd8,
      2: 0xff,
    }),
  ];
  for (const c of casos) {
    const { s, chamadas } = servicos();
    assertEquals(await codigo(extrairBioimpedancia(c, s)), "arquivo_invalido");
    assertEquals(chamadas, []);
  }
});

Deno.test("fluxo feliz: reserva, texto do PDF, IA, rascunho; devolve só o id", async () => {
  const entradas: EntradaIA[] = [];
  const params: ParametrosRascunho[] = [];
  const { s, chamadas } = servicos({
    lerExame: (e) => {
      entradas.push(e);
      return Promise.resolve(LEITURA_REFERENCIA);
    },
    criarRascunho: (p) => {
      params.push(p);
      return Promise.resolve("abc");
    },
  });
  assertEquals(await extrairBioimpedancia(PDF, s), { avaliacao_id: "abc" });
  assertEquals(chamadas, ["reservar", "texto"]);
  assertEquals(entradas, [{ texto: "texto do exame" }]);
  assertEquals(params[0].p_medidas.length, 27);
});

Deno.test("PDF sem texto (escaneado) ou com texto ilegível manda o PDF inteiro; foto manda a imagem", async () => {
  for (
    const texto of [
      () => Promise.resolve("  \n "),
      () => Promise.reject(new Error("x")),
    ]
  ) {
    const entradas: EntradaIA[] = [];
    const { s } = servicos({
      textoDoPdf: texto,
      lerExame: (e) => {
        entradas.push(e);
        return Promise.resolve(LEITURA_REFERENCIA);
      },
    });
    await extrairBioimpedancia(PDF, s);
    assertEquals(entradas.length, 1);
    assert("arquivo" in entradas[0] && entradas[0].arquivo.tipo === "pdf");
  }
  const entradas: EntradaIA[] = [];
  const { s, chamadas } = servicos({
    lerExame: (e) => {
      entradas.push(e);
      return Promise.resolve(LEITURA_REFERENCIA);
    },
  });
  await extrairBioimpedancia(JPEG, s);
  assert("arquivo" in entradas[0] && entradas[0].arquivo.tipo === "imagem");
  assertEquals(chamadas, ["reservar", "rascunho"]);
});

Deno.test("erros da reserva: limite_mensal, no_teacher_link e forbidden passam; resto é desconhecido", async () => {
  for (
    const [msg, esperado, status] of [
      ["limite_mensal", "limite_mensal", 429],
      ["no_teacher_link", "no_teacher_link", 403],
      ["forbidden", "forbidden", 403],
      ["not_authenticated", "not_authenticated", 401],
      ["coisa estranha", "erro_desconhecido", 500],
    ] as const
  ) {
    const { s, chamadas } = servicos({
      reservar: () => Promise.reject(new Error(msg)),
    });
    const e = await assertRejects(
      () => extrairBioimpedancia(PDF, s),
      ErroExtracao,
    );
    assertEquals([e.codigo, e.status], [esperado, status]);
    assertEquals(chamadas, []); // sem IA e sem rascunho
  }
});

Deno.test("falha_leitura: IA falha, IA sem números ou banco recusa o rascunho", async () => {
  const ia = servicos({ lerExame: () => Promise.reject(new Error("api")) });
  assertEquals(await codigo(extrairBioimpedancia(PDF, ia.s)), "falha_leitura");

  const vazia = servicos({ lerExame: () => Promise.resolve({ medidas: [] }) });
  assertEquals(
    await codigo(extrairBioimpedancia(PDF, vazia.s)),
    "falha_leitura",
  );
  assert(!vazia.chamadas.includes("rascunho"));

  for (const msg of ["medidas_vazias", "medida_invalida", "metrica_invalida"]) {
    const { s } = servicos({
      criarRascunho: () => Promise.reject(new Error(msg)),
    });
    assertEquals(await codigo(extrairBioimpedancia(PDF, s)), "falha_leitura");
  }
  const outro = servicos({
    criarRascunho: () => Promise.reject(new Error("leitura_nao_reservada")),
  });
  assertEquals(
    await codigo(extrairBioimpedancia(PDF, outro.s)),
    "erro_desconhecido",
  );
});

Deno.test("limite: a 6ª leitura do mês devolve limite_mensal (cota simulada como a do banco)", async () => {
  let usadas = 0;
  const { s } = servicos({
    reservar: () => {
      if (usadas >= 5) return Promise.reject(new Error("limite_mensal"));
      usadas++;
      return Promise.resolve();
    },
  });
  for (let i = 0; i < 5; i++) await extrairBioimpedancia(PDF, s);
  assertEquals(await codigo(extrairBioimpedancia(PDF, s)), "limite_mensal");
});

Deno.test("nada do exame vai para o log", async () => {
  const linhas: string[] = [];
  const original = { ...console };
  const guardar = (...a: unknown[]) =>
    linhas.push(a.map((x) => Deno.inspect(x)).join(" "));
  Object.assign(console, {
    log: guardar,
    error: guardar,
    warn: guardar,
    info: guardar,
  });
  try {
    const { s } = servicos({
      textoDoPdf: () => Promise.resolve("SEGREDO-DO-EXAME 65,1"),
    });
    await extrairBioimpedancia(PDF, s);
    await extrairBioimpedancia(
      PDF,
      servicos({
        lerExame: () => Promise.reject(new Error("SEGREDO-DO-EXAME")),
      }).s,
    )
      .catch(() => {});
  } finally {
    Object.assign(console, original);
  }
  assertEquals(linhas.join("\n").includes("SEGREDO"), false);
});
