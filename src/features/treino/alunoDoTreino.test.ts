import { beforeEach, describe, expect, it, vi } from "vitest";
import { lerAlunoDoTreino } from "./alunoDoTreino";

const respostas: Record<string, { data?: unknown; error?: unknown }> = {};

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from(tabela: string) {
      const passo = {
        select: () => passo,
        eq: () => passo,
        neq: () => passo,
        maybeSingle: () => passo,
        then: (ok: (r: unknown) => unknown) =>
          Promise.resolve({ error: null, ...respostas[tabela] }).then(ok),
      };
      return passo;
    },
  },
}));

const AGORA = new Date("2026-10-30T01:00:00Z");

const vinculo = {
  student_id: "a1",
  user_id: "u1",
  name: "Juliana Costa",
  link_status: "active",
  current_workout_id: null,
  scheduled_workout_id: null,
};

beforeEach(() => {
  respostas.teacher_student_list = { data: vinculo };
  respostas.profiles = { data: { timezone: "Asia/Tokyo" } };
});

describe("lerAlunoDoTreino", () => {
  it("devolve o nome e o hoje no fuso do aluno (regra 115)", async () => {
    expect(await lerAlunoDoTreino("a1", AGORA)).toEqual({
      id: "a1",
      nome: "Juliana Costa",
      hoje: "2026-10-30",
      temTreinoAtual: false,
      treinoAtual: null,
      convite: null,
    });
  });

  it.each([
    ["convite_pendente", "pendente"],
    ["convite_expirado", "expirado"],
    ["convite_recusado", "recusado"],
  ])(
    "aluno com convite (%s) também recebe treino antes do aceite (regra 122)",
    async (lista, convite) => {
      respostas.teacher_student_list = {
        data: { ...vinculo, user_id: null, link_status: "invited", list_status: lista },
      };
      // Sem conta não há fuso: vale São Paulo (29/10 22:00).
      expect(await lerAlunoDoTreino("a1", AGORA)).toMatchObject({
        convite,
        temTreinoAtual: false,
        hoje: "2026-10-29",
      });
    },
  );

  it.each([
    ["não existe", null],
    ["tem treino ativo", { ...vinculo, current_workout_id: "w1" }],
    ["tem treino agendado", { ...vinculo, scheduled_workout_id: "w2" }],
  ])("nulo quando o aluno %s: o rodapé não oferece criar", async (_, data) => {
    respostas.teacher_student_list = { data };
    expect(await lerAlunoDoTreino("a1", AGORA)).toBeNull();
  });

  describe("modo agendar (regras 77, 106 e 152 (2))", () => {
    const comAtivo = {
      ...vinculo,
      current_workout_id: "w1",
      current_end_date: "2026-11-29",
      current_concluded: false,
    };

    it("com treino ativo no meio: devolve o fim do atual", async () => {
      respostas.teacher_student_list = { data: comAtivo };
      expect(await lerAlunoDoTreino("a1", AGORA, "agendar")).toMatchObject({
        temTreinoAtual: true,
        treinoAtual: { fim: "2026-11-29", concluido: false },
      });
    });

    it("com treino concluído também, marcado como concluído", async () => {
      respostas.teacher_student_list = { data: { ...comAtivo, current_concluded: true } };
      expect(await lerAlunoDoTreino("a1", AGORA, "agendar")).toMatchObject({
        treinoAtual: { concluido: true },
      });
    });

    it("aluno com convite e treino ativo também agenda (regra 153)", async () => {
      respostas.teacher_student_list = {
        data: {
          ...comAtivo,
          user_id: null,
          link_status: "invited",
          list_status: "convite_pendente",
        },
      };
      expect(await lerAlunoDoTreino("a1", AGORA, "agendar")).toMatchObject({
        convite: "pendente",
        treinoAtual: { fim: "2026-11-29" },
      });
    });

    it.each([
      ["sem treino ativo", vinculo],
      ["com treino agendado", { ...comAtivo, scheduled_workout_id: "w2" }],
    ])("nulo %s: o rodapé não oferece agendar", async (_, data) => {
      respostas.teacher_student_list = { data };
      expect(await lerAlunoDoTreino("a1", AGORA, "agendar")).toBeNull();
    });
  });
});
