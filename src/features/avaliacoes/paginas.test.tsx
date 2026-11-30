// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErroApp } from "@/lib/erros";
import { ToastProvider } from "@/ui";

// O jsdom ainda não implementa o <dialog> modal: abrir e fechar só mudam o atributo `open`.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rpc", () => ({ rpc }));
vi.mock("@/lib/supabase", () => ({ supabase: {} }));

import { ComparativoPage } from "./ComparativoPage";
import type { Comparativo } from "./dados";
import { lerComparativo, salvarExameDigitado } from "./dados";
import { DigitarPage } from "./DigitarPage";
import { ListaAvaliacoesPage } from "./ListaAvaliacoesPage";
import type { Avaliacao, Medida } from "./logica";
import { ResultadoPage } from "./ResultadoPage";

const m = (valor: number, extra: Partial<Medida> = {}): Medida => ({
  valor,
  unidade: "kg",
  origem: "digitado",
  faixaMin: null,
  faixaMax: null,
  escala: null,
  ...extra,
});

const set = (id: string, data: string, aparelho: string | null = "InBody"): Avaliacao => ({
  id,
  data,
  aparelho,
  confirmadaEm: `${data}T12:00:00Z`,
  medidas: {
    peso_kg: m(65.1, { faixaMin: 44.6, faixaMax: 60.3 }),
    gordura_pct: m(35.2),
    musculo_esqueletico_kg: m(23),
    massa_gordura_kg: m(22.9),
    massa_magra_kg: m(42.2, { origem: "calculado" }),
    agua_pct: m(47.3, { origem: "calculado" }),
    agua_total_l: m(30.8, { faixaMin: 26.7, faixaMax: 32.6 }),
    tmb_kcal: m(1281),
    gordura_visceral: m(10),
    massa_magra_tronco_kg: m(18.76),
    massa_magra_braco_dir_kg: m(2.13),
    gordura_tronco_kg: m(11.7),
  },
});

const maisRecente = set("c", "2026-09-14");
const meio = set("b", "2026-08-10");
const primeiro = set("a", "2026-07-07");
const lista = [maisRecente, meio, primeiro];

beforeEach(() => rpc.mockReset());
afterEach(cleanup);

describe("Lista (regras 178 e 181)", () => {
  it("aluno: cartões dos exames confirmados e botão para digitar", async () => {
    const aoDigitar = vi.fn();
    const aoAbrir = vi.fn();
    render(
      <ListaAvaliacoesPage
        avaliacoes={lista}
        visao={{ tipo: "aluno" }}
        aoVoltar={vi.fn()}
        aoAbrir={aoAbrir}
        aoDigitar={aoDigitar}
      />,
    );
    expect(screen.getAllByText("Confirmada")).toHaveLength(3);
    expect(screen.getByText("14/09/2026")).toBeVisible();
    expect(screen.getAllByText("35,2%")).toHaveLength(3);
    // Sem IA, nada de PDF, foto ou "Enviar exame".
    expect(screen.queryByText(/PDF|foto|Enviar exame/i)).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Digitar exame" }));
    expect(aoDigitar).toHaveBeenCalled();
    await userEvent.setup().click(screen.getByText("10/08/2026"));
    expect(aoAbrir).toHaveBeenCalledWith("b");
  });

  it("aluno sem exames: estado vazio", () => {
    render(
      <ListaAvaliacoesPage
        avaliacoes={[]}
        visao={{ tipo: "aluno" }}
        aoVoltar={vi.fn()}
        aoAbrir={vi.fn()}
        aoDigitar={vi.fn()}
      />,
    );
    expect(screen.getByText("Ainda não há exames")).toBeVisible();
    expect(screen.getByRole("button", { name: "Digitar exame" })).toBeVisible();
  });

  it("professor: só leitura, com o nome do aluno e sem botão de digitar", () => {
    render(
      <ListaAvaliacoesPage
        avaliacoes={lista}
        visao={{ tipo: "professor", nomeAluno: "Vinicius Alves" }}
        aoVoltar={vi.fn()}
        aoAbrir={vi.fn()}
      />,
    );
    expect(screen.getByText("Vinicius Alves")).toBeVisible();
    expect(screen.getByText("Só leitura")).toBeVisible();
    expect(screen.queryByRole("button", { name: /Digitar|Enviar/ })).toBeNull();
  });

  it("professor sem exames", () => {
    render(
      <ListaAvaliacoesPage
        avaliacoes={[]}
        visao={{ tipo: "professor", nomeAluno: "Vinicius Alves" }}
        aoVoltar={vi.fn()}
        aoAbrir={vi.fn()}
      />,
    );
    expect(screen.getByText("Nenhum exame ainda")).toBeVisible();
  });
});

describe("Resultado (regras 181 e 182)", () => {
  const abrir = (extra: Partial<Parameters<typeof ResultadoPage>[0]> = {}) =>
    render(
      <ResultadoPage
        avaliacao={maisRecente}
        visao={{ tipo: "aluno" }}
        temAnterior
        aoVoltar={vi.fn()}
        aoComparar={vi.fn()}
        {...extra}
      />,
    );

  it("resumo, composição com faixa e massa magra marcada como calculada", () => {
    abrir();
    expect(screen.getByRole("heading", { name: "Avaliação de 14/09/2026" })).toBeVisible();
    const composicao = screen.getByRole("region", { name: "Composição" });
    expect(within(composicao).getByText("65,1 kg")).toBeVisible();
    expect(within(composicao).getByText("Acima da faixa")).toBeVisible();
    expect(within(composicao).getByText("Na faixa")).toBeVisible();
    expect(within(composicao).getAllByText("Calculado pelo app")).toHaveLength(2);
    expect(within(composicao).getByText("42,2 kg")).toBeVisible();
    expect(within(composicao).getByText("47,3%")).toBeVisible();
  });

  it("medida ausente não aparece (nada é inventado)", () => {
    abrir();
    expect(screen.queryByText("Proteína")).toBeNull();
    expect(screen.queryByText("Minerais")).toBeNull();
  });

  it("corpo com texto equivalente e troca entre massa magra e gordura", async () => {
    abrir();
    expect(
      screen.getByRole("img", {
        name: /Massa magra por região.*Tronco 18,76 kg.*Perna dir. sem valor/,
      }),
    ).toBeVisible();
    await userEvent.setup().click(screen.getByRole("radio", { name: "Gordura" }));
    expect(screen.getByRole("img", { name: /Gordura por região.*Tronco 11,70 kg/ })).toBeVisible();
    expect(screen.getByText(/estimado pelo aparelho/)).toBeVisible();
  });

  it("professor vê o nome do aluno e o aparelho", () => {
    abrir({ visao: { tipo: "professor", nomeAluno: "Vinicius Alves" } });
    expect(screen.getByText("Vinicius Alves · InBody")).toBeVisible();
  });

  it("Comparar exames leva ao comparativo; com um exame só fica desabilitado com aviso", async () => {
    const aoComparar = vi.fn();
    abrir({ aoComparar });
    await userEvent.setup().click(screen.getByRole("button", { name: "Comparar exames" }));
    expect(aoComparar).toHaveBeenCalled();
    cleanup();
    abrir({ temAnterior: false });
    expect(screen.getByRole("button", { name: "Comparar exames" })).toBeDisabled();
    expect(screen.getByText("Só um exame por enquanto")).toBeVisible();
  });
});

describe("Comparativo (regras 183 e 186)", () => {
  const dados = (extra: Partial<Comparativo> = {}): Comparativo => ({
    aparelhosDiferentes: false,
    linhas: [
      { metrica: "gordura_pct", valorBase: 38, valorAtual: 35.2, variacao: -2.8 },
      { metrica: "musculo_esqueletico_kg", valorBase: 22.2, valorAtual: 23, variacao: 0.8 },
      { metrica: "tmb_kcal", valorBase: 1255, valorAtual: 1281, variacao: 26 },
      { metrica: "gordura_visceral", valorBase: null, valorAtual: 10, variacao: null },
    ],
    serie: [
      {
        id: "a",
        data: "2026-07-07",
        gordura: 25.6,
        magra: 42.4,
        variacaoGordura: 0,
        variacaoMagra: 0,
      },
      {
        id: "b",
        data: "2026-08-10",
        gordura: 24.3,
        magra: 42.5,
        variacaoGordura: -1.3,
        variacaoMagra: 0.1,
      },
      {
        id: "c",
        data: "2026-09-14",
        gordura: 22.9,
        magra: 42.2,
        variacaoGordura: -2.7,
        variacaoMagra: -0.2,
      },
    ],
    ...extra,
  });

  it("abre com o primeiro exame como base e a variação como modo", async () => {
    const carregar = vi.fn(() => Promise.resolve(dados()));
    render(
      <ComparativoPage avaliacoes={lista} atualId="c" aoVoltar={vi.fn()} carregar={carregar} />,
    );
    await screen.findByRole("table");
    expect(carregar).toHaveBeenCalledWith("a", "c");
    expect(screen.getByText("14/09/2026 comparado com 07/07/2026")).toBeVisible();
    expect(screen.getAllByText("07/07/2026 · primeiro exame")[0]).toBeVisible();
    expect(screen.getByRole("radio", { name: "Variação" })).toBeChecked();
    expect(screen.getByText("↓ 2,8")).toBeVisible();
    expect(screen.getByText("↑ 0,8")).toBeVisible();
    expect(screen.getByText("↑ 26")).toBeVisible();
    // Medida que falta num dos exames fica vazia.
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("Aparelhos diferentes")).toBeNull();
  });

  it("gráfico com legenda e texto equivalente; Valores troca os números", async () => {
    render(
      <ComparativoPage
        avaliacoes={lista}
        atualId="c"
        aoVoltar={vi.fn()}
        carregar={() => Promise.resolve(dados())}
      />,
    );
    await screen.findByRole("table");
    expect(screen.getByText("Massa de gordura")).toBeVisible();
    expect(screen.getByText("Massa magra")).toBeVisible();
    expect(
      screen.getByRole("img", { name: /Variação desde o exame base.*14\/09 −2,7/ }),
    ).toBeVisible();
    await userEvent.setup().click(screen.getByRole("radio", { name: "Valores" }));
    expect(screen.getByRole("img", { name: /Valores de cada exame.*14\/09 22,9/ })).toBeVisible();
  });

  it("aparelhos diferentes mostram o aviso, sem julgamento", async () => {
    render(
      <ComparativoPage
        avaliacoes={[maisRecente, set("a", "2026-07-07", "Tanita")]}
        atualId="c"
        aoVoltar={vi.fn()}
        carregar={() => Promise.resolve(dados({ aparelhosDiferentes: true }))}
      />,
    );
    expect(await screen.findByText("Aparelhos diferentes")).toBeVisible();
    expect(screen.getByText(/outro aparelho \(Tanita\)/)).toBeVisible();
    expect(screen.getByText(/podem não ser equivalentes/)).toBeVisible();
  });

  it("trocar o exame base recarrega a comparação com o exame escolhido", async () => {
    const carregar = vi.fn(() => Promise.resolve(dados()));
    render(
      <ComparativoPage avaliacoes={lista} atualId="c" aoVoltar={vi.fn()} carregar={carregar} />,
    );
    await screen.findByRole("table");
    const usuario = userEvent.setup();
    await usuario.click(screen.getByText("Trocar"));
    await usuario.click(screen.getByRole("button", { name: /10\/08\/2026 · exame anterior/ }));
    await waitFor(() => expect(carregar).toHaveBeenLastCalledWith("b", "c"));
    expect(await screen.findByText("14/09/2026 comparado com 10/08/2026")).toBeVisible();
  });

  it("com um exame anterior só, não há o que trocar", async () => {
    render(
      <ComparativoPage
        avaliacoes={[maisRecente, primeiro]}
        atualId="c"
        aoVoltar={vi.fn()}
        carregar={() => Promise.resolve(dados())}
      />,
    );
    await screen.findByRole("table");
    expect(screen.queryByText("Trocar")).toBeNull();
  });

  it("exame sem anterior: aviso em vez de comparativo", () => {
    render(<ComparativoPage avaliacoes={lista} atualId="a" aoVoltar={vi.fn()} />);
    expect(screen.getByText("Só um exame por enquanto")).toBeVisible();
  });

  it("erro na leitura mostra o texto e deixa tentar de novo", async () => {
    const carregar = vi
      .fn()
      .mockRejectedValueOnce(new ErroApp("avaliacao_nao_encontrada"))
      .mockResolvedValue(dados());
    render(
      <ComparativoPage avaliacoes={lista} atualId="c" aoVoltar={vi.fn()} carregar={carregar} />,
    );
    expect(await screen.findByText("Não encontramos este exame.")).toBeVisible();
    await userEvent.setup().click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("table")).toBeVisible();
  });
});

describe("Digitar os valores (regras 180, 182 e 184)", () => {
  const abrir = (aoSalvar = vi.fn(() => Promise.resolve("novo")), aoSalvo = vi.fn()) => {
    render(
      <ToastProvider>
        <DigitarPage hoje="2026-11-30" aoVoltar={vi.fn()} aoSalvar={aoSalvar} aoSalvo={aoSalvo} />
      </ToastProvider>,
    );
    return { aoSalvar, aoSalvo };
  };

  it("sem data e sem peso, marca os dois campos e não salva", async () => {
    const { aoSalvar } = abrir();
    await userEvent.setup().click(screen.getByRole("button", { name: "Salvar exame" }));
    expect(await screen.findByText("Informe a data do exame.")).toBeVisible();
    expect(screen.getByText("Informe o peso do exame.")).toBeVisible();
    expect(aoSalvar).not.toHaveBeenCalled();
  });

  it("data futura não passa", async () => {
    const { aoSalvar } = abrir();
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText("Data do exame"), "01122026");
    await usuario.type(screen.getByLabelText("Peso (kg)"), "65,1");
    await usuario.click(screen.getByRole("button", { name: "Salvar exame" }));
    expect(await screen.findByText("Confira a data do exame.")).toBeVisible();
    expect(aoSalvar).not.toHaveBeenCalled();
  });

  it("salva só o que foi preenchido, em número, e volta", async () => {
    const { aoSalvar, aoSalvo } = abrir();
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText("Data do exame"), "14092026");
    await usuario.type(screen.getByLabelText("Aparelho (opcional)"), "InBody");
    await usuario.type(screen.getByLabelText("Peso (kg)"), "65,1");
    await usuario.type(screen.getByLabelText("Gordura (%)"), "35,2");
    await usuario.click(screen.getByRole("button", { name: "Salvar exame" }));
    await waitFor(() => expect(aoSalvo).toHaveBeenCalled());
    expect(aoSalvar).toHaveBeenCalledWith({
      data: "2026-09-14",
      aparelho: "InBody",
      medidas: [
        { metrica: "peso_kg", valor: 65.1 },
        { metrica: "gordura_pct", valor: 35.2 },
      ],
    });
  });

  it("Mais medidas abre os campos extras", async () => {
    abrir();
    expect(screen.queryByLabelText("Proteína (kg)")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: /Mais medidas/ }));
    expect(screen.getByLabelText("Proteína (kg)")).toBeVisible();
    expect(screen.getByLabelText("Gordura · tronco (kg)")).toBeVisible();
  });

  it("erro do banco no peso vai para o campo; sem professor vira toast curto", async () => {
    const aoSalvar = vi
      .fn()
      .mockRejectedValueOnce(new ErroApp("peso_obrigatorio"))
      .mockRejectedValueOnce(new ErroApp("no_teacher_link"));
    abrir(aoSalvar);
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText("Data do exame"), "14092026");
    await usuario.type(screen.getByLabelText("Peso (kg)"), "65");
    await usuario.click(screen.getByRole("button", { name: "Salvar exame" }));
    expect(await screen.findByText("Informe o peso do exame.")).toBeVisible();
    await usuario.click(screen.getByRole("button", { name: "Salvar exame" }));
    const aviso = await screen.findByText("Você ainda não tem um professor.");
    expect(aviso.textContent!.length).toBeLessThanOrEqual(60);
  });

  it("sem conexão mantém o que foi digitado", async () => {
    abrir(vi.fn().mockRejectedValue(new ErroApp("sem_conexao")));
    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText("Data do exame"), "14092026");
    await usuario.type(screen.getByLabelText("Peso (kg)"), "65");
    await usuario.click(screen.getByRole("button", { name: "Salvar exame" }));
    expect(await screen.findByText("Sem conexão")).toBeVisible();
    expect(screen.getByLabelText("Peso (kg)")).toHaveValue("65");
  });
});

describe("Acesso aos dados: só as funções do modo digitar (decisão de 30/11/2026)", () => {
  it("salvar chama só criar_avaliacao_manual", async () => {
    rpc.mockResolvedValue("id1");
    await salvarExameDigitado({
      data: "2026-09-14",
      aparelho: " InBody ",
      medidas: [{ metrica: "peso_kg", valor: 65.1 }],
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("criar_avaliacao_manual", {
      p_data_exame: "2026-09-14",
      p_aparelho: "InBody",
      p_medidas: [{ metrica: "peso_kg", valor: 65.1 }],
    });
  });

  it("o comparativo lê as duas leituras e liga o aviso de aparelhos diferentes", async () => {
    rpc.mockImplementation((nome: string) =>
      Promise.resolve(
        nome === "comparar_avaliacoes"
          ? [
              {
                metrica: "peso_kg",
                valor_base: "68.0",
                valor_atual: "65.1",
                variacao: "-2.9",
                aparelhos_diferentes: true,
              },
            ]
          : [
              {
                avaliacao_id: "a",
                data_exame: "2026-07-07",
                massa_gordura_kg: 25.6,
                massa_magra_kg: null,
                variacao_gordura_kg: 0,
                variacao_magra_kg: null,
              },
            ],
      ),
    );
    const c = await lerComparativo("a", "c");
    expect(rpc.mock.calls.map((x) => x[0]).sort()).toEqual([
      "comparar_avaliacoes",
      "serie_avaliacoes",
    ]);
    expect(c.aparelhosDiferentes).toBe(true);
    expect(c.linhas[0]).toEqual({
      metrica: "peso_kg",
      valorBase: 68,
      valorAtual: 65.1,
      variacao: -2.9,
    });
    expect(c.serie[0]).toMatchObject({ magra: null, gordura: 25.6 });
  });
});
