import { describe, expect, it } from "vitest";
import {
  cargaAoFimDoTreino,
  chipDeHoje,
  exercicioComCarga,
  textoDoTreinoPassado,
  ultimoDiaDoTreino,
  vezesFeita,
} from "./treinoPassado";

// Regra 188: a carga ao fim de um treino passado é a última edição (regra 28) feita até o último
// dia em que ele esteve ativo (véspera do início do seguinte, regras 43, 110 e 187), no fuso do
// aluno (regra 115).

const SP = "America/Sao_Paulo";

describe("ultimoDiaDoTreino", () => {
  it("é a véspera do início do treino seguinte", () => {
    expect(ultimoDiaDoTreino("2026-10-05")).toBe("2026-10-04");
  });
  it("vira mês e ano", () => {
    expect(ultimoDiaDoTreino("2026-03-01")).toBe("2026-02-28");
    expect(ultimoDiaDoTreino("2027-01-01")).toBe("2026-12-31");
  });
});

describe("cargaAoFimDoTreino (regra 188)", () => {
  const fim = "2026-10-04";

  it("pega a última edição até o fim, ignorando as de depois", () => {
    const registros = [
      { kg: 40, editadoEm: "2026-09-01T12:00:00Z" },
      { kg: 50, editadoEm: "2026-09-27T12:00:00Z" },
      { kg: 55, editadoEm: "2026-10-20T12:00:00Z" },
    ];
    expect(cargaAoFimDoTreino(registros, fim, SP)).toEqual({ kg: 50, dia: "2026-09-27" });
  });

  it("não depende da ordem em que os registros chegam", () => {
    const registros = [
      { kg: 55, editadoEm: "2026-10-20T12:00:00Z" },
      { kg: 50, editadoEm: "2026-09-27T12:00:00Z" },
      { kg: 40, editadoEm: "2026-09-01T12:00:00Z" },
    ];
    expect(cargaAoFimDoTreino(registros, fim, SP)).toEqual({ kg: 50, dia: "2026-09-27" });
  });

  it("sem registro até o fim (só depois, ou nenhum): nulo", () => {
    expect(cargaAoFimDoTreino([{ kg: 20, editadoEm: "2026-10-06T12:00:00Z" }], fim, SP)).toBeNull();
    expect(cargaAoFimDoTreino([], fim, SP)).toBeNull();
  });

  it("vale a edição feita depois da data de fim, enquanto o treino seguia ativo (regras 43 e 110)", () => {
    // Treino com fim planejado em 27/09 que seguiu ativo até a véspera do seguinte (04/10).
    const registros = [
      { kg: 45, editadoEm: "2026-09-26T12:00:00Z" },
      { kg: 47.5, editadoEm: "2026-10-02T12:00:00Z" },
    ];
    expect(cargaAoFimDoTreino(registros, fim, SP)).toEqual({ kg: 47.5, dia: "2026-10-02" });
  });

  it("conta o dia no fuso do aluno, não em UTC", () => {
    // 05/10 01:30 em UTC ainda é 04/10 22:30 em São Paulo: entra.
    const tarde = [{ kg: 60, editadoEm: "2026-10-05T01:30:00Z" }];
    expect(cargaAoFimDoTreino(tarde, fim, SP)).toEqual({ kg: 60, dia: "2026-10-04" });
    // Em Tóquio o mesmo instante já é 05/10: fica de fora.
    expect(cargaAoFimDoTreino(tarde, fim, "Asia/Tokyo")).toBeNull();
  });
});

describe("chipDeHoje", () => {
  it("mostra a carga atual quando ela difere da do fim do treino", () => {
    expect(chipDeHoje(55, { kg: 50, dia: "2026-09-27" })).toBe("Hoje: 55 kg");
    expect(chipDeHoje(42.5, { kg: 40, dia: "2026-09-27" })).toBe("Hoje: 42,5 kg");
  });
  it("some quando é a mesma carga ou falta uma das duas", () => {
    expect(chipDeHoje(50, { kg: 50, dia: "2026-09-27" })).toBeNull();
    expect(chipDeHoje(null, { kg: 50, dia: "2026-09-27" })).toBeNull();
    expect(chipDeHoje(55, null)).toBeNull();
  });
});

describe("exercicioComCarga", () => {
  it("só os modos sim e opcional têm carga (regra 123)", () => {
    expect(exercicioComCarga({ visivel: true, modoDeCarga: "required" })).toBe(true);
    expect(exercicioComCarga({ visivel: true, modoDeCarga: "optional" })).toBe(true);
    expect(exercicioComCarga({ visivel: true, modoDeCarga: "none" })).toBe(false);
  });
  it("exercício que o professor não enxerga não mostra carga", () => {
    expect(exercicioComCarga({ visivel: false, modoDeCarga: "required" })).toBe(false);
  });
});

describe("textos do treino passado", () => {
  it("período, semanas e treinos feitos", () => {
    expect(textoDoTreinoPassado("2026-08-10", "2026-10-04", 8, 24)).toBe(
      "10/08 – 04/10 · 8 semanas · 24 treinos feitos",
    );
    expect(textoDoTreinoPassado("2026-08-10", "2026-08-16", 1, 1)).toBe(
      "10/08 – 16/08 · 1 semana · 1 treino feito",
    );
    expect(textoDoTreinoPassado("2026-08-10", "2026-08-16", 1, 0)).toBe(
      "10/08 – 16/08 · 1 semana · nenhum treino feito",
    );
  });
  it("vezes que a ficha foi feita", () => {
    expect(vezesFeita(9)).toBe("Feita 9 vezes");
    expect(vezesFeita(1)).toBe("Feita 1 vez");
    expect(vezesFeita(0)).toBe("Não foi feita");
  });
});
