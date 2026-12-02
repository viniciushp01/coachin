import { describe, expect, it } from "vitest";
import { confirmacaoDaTroca, inicioSugerido } from "./trocaDoTreino";

const HOJE = "2026-11-10";
const ATUAL = { fim: "2026-11-29", concluido: false };

describe("inicioSugerido (regra 152 (2))", () => {
  it("dia seguinte ao fim do treino ativo", () => {
    expect(inicioSugerido(HOJE, ATUAL)).toBe("2026-11-30");
  });

  it("vira o mês e o ano", () => {
    expect(inicioSugerido(HOJE, { fim: "2026-12-31", concluido: false })).toBe("2027-01-01");
  });

  it("treino concluído: amanhã", () => {
    expect(inicioSugerido(HOJE, { fim: "2026-11-01", concluido: true })).toBe("2026-11-11");
  });

  it("sem treino atual: hoje", () => {
    expect(inicioSugerido(HOJE, null)).toBe(HOJE);
  });
});

describe("confirmacaoDaTroca (regra 187)", () => {
  const base = { hoje: HOJE, atual: ATUAL, nome: "Juliana Costa" };

  it("início depois do fim: salva direto", () => {
    expect(confirmacaoDaTroca({ ...base, inicio: "2026-11-30" })).toBeNull();
  });

  it("início antes do fim e depois de hoje: troca antes do fim, com as datas", () => {
    expect(confirmacaoDaTroca({ ...base, inicio: "2026-11-15" })).toEqual({
      titulo: "Trocar o treino antes do fim?",
      texto:
        "O treino atual de Juliana ainda vai até 29/11. O novo começa em 15/11 e substitui o atual nessa data.",
      confirmar: "Agendar mesmo assim",
    });
  });

  it("início no próprio dia do fim também pergunta", () => {
    expect(confirmacaoDaTroca({ ...base, inicio: "2026-11-29" })?.confirmar).toBe(
      "Agendar mesmo assim",
    );
  });

  it("início hoje: troca agora", () => {
    expect(confirmacaoDaTroca({ ...base, inicio: HOJE })).toEqual({
      titulo: "Trocar o treino agora?",
      texto: "O treino atual de Juliana vai para o Histórico agora e o novo já fica ativo.",
      confirmar: "Trocar agora",
    });
  });

  it("treino atual concluído ou sem treino atual: salva direto", () => {
    expect(
      confirmacaoDaTroca({ ...base, inicio: HOJE, atual: { fim: "2026-11-09", concluido: true } }),
    ).toBeNull();
    expect(confirmacaoDaTroca({ ...base, inicio: HOJE, atual: null })).toBeNull();
  });
});
