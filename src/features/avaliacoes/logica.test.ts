import { describe, expect, it } from "vitest";
import {
  anterioresA,
  CAMPOS_EXTRAS,
  CAMPOS_PRINCIPAIS,
  exameBasePadrao,
  lerNumero,
  marcasDoEixo,
  medidaEmTexto,
  montarMedidas,
  ordenarDoMaisRecente,
  situacaoNaFaixa,
  variacaoComSinal,
  variacaoEmTexto,
  type Avaliacao,
  type Medida,
} from "./logica";

const av = (id: string, data: string, confirmadaEm = `${data}T12:00:00Z`): Avaliacao => ({
  id,
  data,
  aparelho: "InBody",
  confirmadaEm,
  medidas: {},
});

const medida = (valor: number, extra: Partial<Medida> = {}): Medida => ({
  valor,
  unidade: "kg",
  origem: "digitado",
  faixaMin: null,
  faixaMax: null,
  escala: null,
  ...extra,
});

describe("ordem e exame base (regra 186)", () => {
  const lista = ordenarDoMaisRecente([
    av("b", "2026-08-10"),
    av("c", "2026-09-14"),
    av("a", "2026-07-07"),
  ]);

  it("do mais recente ao mais antigo, desempatando pela hora da confirmação", () => {
    expect(lista.map((x) => x.id)).toEqual(["c", "b", "a"]);
    const mesmoDia = ordenarDoMaisRecente([
      av("x", "2026-09-14", "2026-09-14T10:00:00Z"),
      av("y", "2026-09-14", "2026-09-14T18:00:00Z"),
    ]);
    expect(mesmoDia.map((x) => x.id)).toEqual(["y", "x"]);
  });

  it("o exame base ao abrir é o primeiro exame; só os anteriores ao atual são candidatos", () => {
    expect(exameBasePadrao(lista, "c")?.id).toBe("a");
    expect(anterioresA(lista, "c").map((x) => x.id)).toEqual(["b", "a"]);
    expect(anterioresA(lista, "b").map((x) => x.id)).toEqual(["a"]);
  });

  it("o primeiro exame (ou um exame que não existe) não tem base: comparar fica desabilitado", () => {
    expect(exameBasePadrao(lista, "a")).toBeNull();
    expect(anterioresA(lista, "a")).toEqual([]);
    expect(exameBasePadrao(lista, "zzz")).toBeNull();
  });
});

describe("textos da variação (regras 183 e 186: direção e tamanho, sem julgamento)", () => {
  it("seta e número na tabela", () => {
    expect(variacaoEmTexto(-2.8, 1)).toBe("↓ 2,8");
    expect(variacaoEmTexto(0.8, 1)).toBe("↑ 0,8");
    expect(variacaoEmTexto(26, 0)).toBe("↑ 26");
    expect(variacaoEmTexto(-1, 0)).toBe("↓ 1");
  });

  it("sem mudança, só o número, sem seta", () => {
    expect(variacaoEmTexto(0, 1)).toBe("0,0");
    expect(variacaoEmTexto(0.04, 1)).toBe("0,0");
  });

  it("sinal no gráfico, com o menos de verdade", () => {
    expect(variacaoComSinal(-1.3)).toBe("−1,3");
    expect(variacaoComSinal(0.1)).toBe("+0,1");
    expect(variacaoComSinal(0)).toBe("0,0");
  });
});

describe("medidas em texto (regra 182)", () => {
  it("unidade de cada medida", () => {
    expect(medidaEmTexto("gordura_pct", medida(35.2))).toBe("35,2%");
    expect(medidaEmTexto("agua_total_l", medida(30.8))).toBe("30,8 L");
    expect(medidaEmTexto("tmb_kcal", medida(1281))).toBe("1.281 kcal");
    expect(medidaEmTexto("gordura_visceral", medida(10))).toBe("Nível 10");
    expect(medidaEmTexto("rcq", medida(0.9))).toBe("0,90");
  });

  it("situação na faixa do aparelho; sem faixa completa, nada", () => {
    expect(situacaoNaFaixa(medida(22.9, { faixaMin: 10.5, faixaMax: 16.8 }))).toBe("acima");
    expect(situacaoNaFaixa(medida(8, { faixaMin: 10.5, faixaMax: 16.8 }))).toBe("abaixo");
    expect(situacaoNaFaixa(medida(30.8, { faixaMin: 26.7, faixaMax: 32.6 }))).toBe("na");
    expect(situacaoNaFaixa(medida(30.8, { faixaMin: 26.7 }))).toBeNull();
  });
});

describe("digitar os valores (regras 180 e 182)", () => {
  it("aceita vírgula ou ponto, até 3 casas, e recusa o que não é número", () => {
    expect(lerNumero("65,1")).toBe(65.1);
    expect(lerNumero(" 65.125 ")).toBe(65.125);
    expect(lerNumero("65,1234")).toBeNull();
    expect(lerNumero("abc")).toBeNull();
    expect(lerNumero("-3")).toBeNull();
    expect(lerNumero("−3,2", true)).toBe(-3.2);
  });

  it("campo vazio fica de fora; só o peso é obrigatório", () => {
    expect(montarMedidas({ peso_kg: "65,1", gordura_pct: "35,2" }, CAMPOS_PRINCIPAIS)).toEqual({
      medidas: [
        { metrica: "peso_kg", valor: 65.1 },
        { metrica: "gordura_pct", valor: 35.2 },
      ],
      erros: {},
    });
    expect(montarMedidas({ gordura_pct: "35" }, CAMPOS_PRINCIPAIS).erros).toEqual({
      peso_kg: "Informe o peso do exame.",
    });
  });

  it("valor fora do plausível do catálogo ou não numérico marca o campo", () => {
    const { erros } = montarMedidas(
      { peso_kg: "65", gordura_pct: "90", agua_total_l: "x" },
      CAMPOS_PRINCIPAIS,
    );
    expect(erros).toEqual({ gordura_pct: "Confira o valor.", agua_total_l: "Confira o valor." });
  });

  it("massa de gordura igual ou maior que o peso não fecha", () => {
    const { erros } = montarMedidas({ peso_kg: "65", massa_gordura_kg: "70" }, CAMPOS_PRINCIPAIS);
    expect(erros).toEqual({ massa_gordura_kg: "Confira o valor." });
  });

  it("não há campo de massa magra nem de % de água: o banco calcula", () => {
    const chaves = [...CAMPOS_PRINCIPAIS, ...CAMPOS_EXTRAS].map((c) => c.metrica);
    expect(chaves).not.toContain("massa_magra_kg");
    expect(chaves).not.toContain("agua_pct");
  });

  it("os controles do aparelho aceitam sinal negativo", () => {
    const { medidas, erros } = montarMedidas({ controle_peso_kg: "-5,2" }, CAMPOS_EXTRAS);
    expect(erros).toEqual({});
    expect(medidas).toEqual([{ metrica: "controle_peso_kg", valor: -5.2 }]);
  });
});

describe("eixo do gráfico", () => {
  it("marcas redondas que cobrem o intervalo", () => {
    const marcas = marcasDoEixo(-2.7, 0.1);
    expect(marcas[0]).toBeLessThanOrEqual(-2.7);
    expect(marcas[marcas.length - 1]).toBeGreaterThanOrEqual(0.1);
    expect(marcas).toContain(0);
    const valores = marcasDoEixo(22.9, 42.5);
    expect(valores[0]).toBeLessThanOrEqual(22.9);
    expect(valores[valores.length - 1]).toBeGreaterThanOrEqual(42.5);
  });
});
