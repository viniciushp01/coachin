import clsx from "clsx";
import { useEffect, useState } from "react";
import { ErroApp, erroDaResposta } from "@/lib/erros";
import { BackButton, Button, EmptyState, Notice, SegmentedControl, Sheet, Tela } from "@/ui";
import type { Comparativo } from "./dados";
import { lerComparativo } from "./dados";
import { GraficoDaEvolucao, type ModoDoGrafico } from "./GraficoDaEvolucao";
import {
  anterioresA,
  dataEmTexto,
  diaEMesEmTexto,
  exameBasePadrao,
  MEDIDAS_DO_COMPARATIVO,
  numeroEmTexto,
  variacaoEmTexto,
  type Avaliacao,
} from "./logica";

/** Rótulo do exame na escolha: "07/07/2026 · primeiro exame" ou "10/08/2026 · exame anterior". */
function rotuloDoExame(a: Avaliacao, primeiro: boolean) {
  return `${dataEmTexto(a.data)} · ${primeiro ? "primeiro exame" : "exame anterior"}`;
}

/**
 * Comparativo entre o exame atual e um exame anterior (Figma "Aluno · Avaliações" seção 3 e
 * "Professor · Avaliações" seção 2; regras 183 e 186). O exame base abre no primeiro exame; dá para
 * trocar por qualquer exame anterior confirmado. Gráfico "Variação" (padrão) ou "Valores", tabela
 * das 8 medidas com seta e número, sem julgamento, e aviso se os aparelhos forem diferentes.
 */
export function ComparativoPage({
  avaliacoes,
  atualId,
  apoio,
  aoVoltar,
  carregar = lerComparativo,
}: {
  /** Todos os exames confirmados, do mais recente ao mais antigo. */
  avaliacoes: Avaliacao[];
  atualId: string;
  /** Linha abaixo do título (a data do exame atual comparada com a do base). */
  apoio?: string;
  aoVoltar: () => void;
  carregar?: (baseId: string, atualId: string) => Promise<Comparativo>;
}) {
  const atual = avaliacoes.find((a) => a.id === atualId);
  const anteriores = anterioresA(avaliacoes, atualId);
  const primeiro = exameBasePadrao(avaliacoes, atualId);
  const [baseId, setBaseId] = useState(primeiro?.id ?? "");
  const [modo, setModo] = useState<ModoDoGrafico>("variacao");
  const [escolhendo, setEscolhendo] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  // O resultado guarda a chave do pedido: se não é a do pedido atual, ainda está carregando.
  const chave = `${baseId}|${atualId}|${tentativa}`;
  const [resultado, setResultado] = useState<{
    chave: string;
    dados?: Comparativo;
    mensagem?: string;
  } | null>(null);
  const base = avaliacoes.find((a) => a.id === baseId);

  useEffect(() => {
    if (!baseId) return;
    let ativo = true;
    carregar(baseId, atualId).then(
      (dados) => ativo && setResultado({ chave, dados }),
      (erro: unknown) =>
        ativo &&
        setResultado({
          chave,
          mensagem: (erro instanceof ErroApp ? erro : erroDaResposta(erro)).message,
        }),
    );
    return () => {
      ativo = false;
    };
  }, [baseId, atualId, carregar, chave]);
  const atualizado = resultado?.chave === chave ? resultado : null;
  const dados = atualizado?.dados;

  // Com um exame só (ou sem exame anterior), não há o que comparar (regra 186).
  if (!atual || !base) {
    return (
      <Tela logo={false}>
        <BackButton onClick={aoVoltar} />
        <h1 className="text-title-screen">Comparar exames</h1>
        <EmptyState icone="trending_up" titulo="Só um exame por enquanto">
          Com um segundo exame confirmado, você compara a evolução aqui.
        </EmptyState>
      </Tela>
    );
  }

  const dia = diaEMesEmTexto;
  return (
    <Tela logo={false}>
      <BackButton onClick={aoVoltar} />
      <header className="flex flex-col gap-4">
        <h1 className="text-title-screen">Comparar exames</h1>
        <p className="text-body text-text-secondary">
          {apoio ?? `${dataEmTexto(atual.data)} comparado com ${dataEmTexto(base.data)}`}
        </p>
      </header>
      <section aria-label="Comparar com" className="flex flex-col gap-8">
        <h2 className="text-overline text-text-secondary">Comparar com</h2>
        <button
          type="button"
          onClick={() => setEscolhendo(true)}
          disabled={anteriores.length < 2}
          className="flex w-full items-center justify-between gap-12 rounded-tile bg-bg-surface p-16 text-left disabled:opacity-100"
        >
          <span className="flex min-w-0 flex-col gap-2">
            <span className="text-body-strong text-text-primary">
              {rotuloDoExame(base, base.id === primeiro?.id)}
            </span>
            {base.aparelho && (
              <span className="text-caption break-words text-text-secondary">{base.aparelho}</span>
            )}
          </span>
          {anteriores.length >= 2 && (
            <span className="shrink-0 text-label-strong text-text-secondary">Trocar</span>
          )}
        </button>
      </section>
      {!atualizado && (
        <p role="status" className="text-body text-text-secondary">
          Carregando…
        </p>
      )}
      {atualizado?.mensagem !== undefined && (
        <>
          <Notice tom="danger" titulo="Não deu para comparar">
            {atualizado.mensagem}
          </Notice>
          <Button variante="secondary" onClick={() => setTentativa((t) => t + 1)}>
            Tentar de novo
          </Button>
        </>
      )}
      {dados && (
        <>
          {dados.aparelhosDiferentes && (
            <Notice tom="info" titulo="Aparelhos diferentes">
              {base.aparelho
                ? `O exame de ${dia(base.data)} foi feito em outro aparelho (${base.aparelho}). `
                : `Não sabemos se os exames foram feitos no mesmo aparelho. `}
              Os números podem não ser equivalentes.
            </Notice>
          )}
          <section aria-label="Gráfico" className="flex flex-col gap-12">
            <h2 className="text-overline text-text-secondary">
              {modo === "variacao"
                ? `Variação desde ${dia(base.data)} (kg)`
                : "Gordura e massa magra (kg)"}
            </h2>
            <div className="flex flex-col gap-16 rounded-card bg-bg-surface p-20">
              <SegmentedControl
                rotulo="Mostrar"
                opcoes={[
                  { valor: "variacao", rotulo: "Variação" },
                  { valor: "valores", rotulo: "Valores" },
                ]}
                valor={modo}
                aoMudar={setModo}
              />
              <GraficoDaEvolucao pontos={dados.serie} modo={modo} />
              {modo === "variacao" && (
                <p className="text-caption text-text-secondary">
                  Quanto mudou em relação ao exame de {dia(base.data)}.
                </p>
              )}
            </div>
          </section>
          <section aria-label="Variação entre os dois exames" className="flex flex-col gap-8">
            <h2 className="text-overline text-text-secondary">Variação entre os dois exames</h2>
            <table className="w-full border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-caption text-text-secondary">
                  <th scope="col" className="font-normal pb-8">
                    Medida
                  </th>
                  <th scope="col" className="font-normal pb-8 text-right">
                    {dia(base.data)}
                  </th>
                  <th scope="col" className="font-normal pb-8 text-right">
                    {dia(atual.data)}
                  </th>
                  <th scope="col" className="font-normal pb-8 text-right">
                    Variação
                  </th>
                </tr>
              </thead>
              <tbody>
                {dados.linhas
                  .filter((l) => MEDIDAS_DO_COMPARATIVO[l.metrica])
                  .map((l, i) => {
                    const def = MEDIDAS_DO_COMPARATIVO[l.metrica]!;
                    const celula = clsx("border-t border-border-subtle py-12 text-body");
                    return (
                      <tr key={l.metrica} data-linha={i}>
                        <th
                          scope="row"
                          className={clsx(celula, "font-normal pr-8 text-text-primary")}
                        >
                          {def.rotulo}
                        </th>
                        <td className={clsx(celula, "text-right text-text-secondary")}>
                          {l.valorBase === null ? "—" : numeroEmTexto(l.valorBase, def.casas)}
                        </td>
                        <td className={clsx(celula, "text-right text-text-secondary")}>
                          {l.valorAtual === null ? "—" : numeroEmTexto(l.valorAtual, def.casas)}
                        </td>
                        <td
                          className={clsx(celula, "text-right text-body-strong text-text-primary")}
                        >
                          {l.variacao === null ? "—" : variacaoEmTexto(l.variacao, def.casas)}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            <p className="text-caption text-text-secondary">
              A variação mostra só a direção da mudança entre os dois exames.
            </p>
          </section>
        </>
      )}
      <Sheet aberta={escolhendo} aoFechar={() => setEscolhendo(false)} titulo="Comparar com">
        <p className="text-body text-text-secondary">
          Escolha um exame anterior. Só aparecem exames confirmados.
        </p>
        <ul className="mt-16 flex flex-col gap-8">
          {anteriores.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                aria-pressed={a.id === baseId}
                onClick={() => {
                  setBaseId(a.id);
                  setEscolhendo(false);
                }}
                className={clsx(
                  "flex w-full flex-col gap-2 rounded-tile p-16 text-left active:bg-bg-surface-raised",
                  a.id === baseId ? "bg-bg-surface-raised" : "bg-bg-surface",
                )}
              >
                <span className="text-body-strong text-text-primary">
                  {rotuloDoExame(a, a.id === primeiro?.id)}
                </span>
                {a.aparelho && (
                  <span className="text-caption break-words text-text-secondary">{a.aparelho}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </Tela>
  );
}
