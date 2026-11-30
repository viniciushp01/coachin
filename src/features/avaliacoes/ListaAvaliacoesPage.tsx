import { LEITURA_POR_IA } from "@/lib/avaliacoes";
import { primeiroNome } from "@/lib/listas";
import { BackButton, BarraFixa, Button, Chip, EmptyState, Icon, Notice, Tela } from "@/ui";
import { dataEmTexto, numeroEmTexto, type Avaliacao } from "./logica";

export type VisaoDaAvaliacao = { tipo: "aluno" } | { tipo: "professor"; nomeAluno: string };

/** Os três números do cartão da lista (Figma: gordura, músculo e peso). */
function Destaques({ avaliacao }: { avaliacao: Avaliacao }) {
  const { medidas } = avaliacao;
  const musculo = medidas["musculo_esqueletico_kg"] ?? medidas["musculo_total_kg"];
  const itens = [
    medidas["gordura_pct"] && {
      valor: numeroEmTexto(medidas["gordura_pct"].valor, 1) + "%",
      rotulo: "Gordura",
    },
    musculo && { valor: numeroEmTexto(musculo.valor, 1), rotulo: "Músculo (kg)" },
    medidas["peso_kg"] && {
      valor: numeroEmTexto(medidas["peso_kg"].valor, 1),
      rotulo: "Peso (kg)",
    },
  ].filter((i): i is { valor: string; rotulo: string } => Boolean(i));
  if (itens.length === 0) return null;
  return (
    <dl className="flex gap-24">
      {itens.map((i) => (
        <div key={i.rotulo} className="flex flex-col-reverse gap-2">
          <dt className="text-caption text-text-secondary">{i.rotulo}</dt>
          <dd className="text-number-md text-text-primary">{i.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Lista dos exames confirmados, do mais recente ao mais antigo. Aluno (Figma "Aluno · Avaliações",
 * seção 1; regras 178 e 181): botão para digitar os valores. Professor (Figma "Professor ·
 * Avaliações", seção 1): só leitura, com o aviso de que o aluno envia e confirma.
 */
export function ListaAvaliacoesPage({
  avaliacoes,
  visao,
  aoVoltar,
  aoAbrir,
  aoDigitar,
}: {
  avaliacoes: Avaliacao[];
  visao: VisaoDaAvaliacao;
  aoVoltar: () => void;
  aoAbrir: (id: string) => void;
  aoDigitar?: () => void;
}) {
  const doAluno = visao.tipo === "aluno";
  const vazio = avaliacoes.length === 0;
  // Sem a leitura por IA o aluno só digita; o botão e os textos acompanham.
  const botao = LEITURA_POR_IA ? "Enviar exame" : "Digitar exame";
  return (
    <Tela barra={doAluno ? "um" : undefined} logo={false}>
      <BackButton onClick={aoVoltar} />
      <header className="flex flex-col gap-4">
        <h1 className="text-title-screen break-words">Avaliações físicas</h1>
        <p className="text-body text-text-secondary">
          {visao.tipo === "professor"
            ? visao.nomeAluno
            : vazio
              ? "Seus exames de bioimpedância."
              : "Do mais recente ao mais antigo."}
        </p>
      </header>
      {vazio ? (
        doAluno ? (
          <EmptyState icone="trending_up" titulo="Ainda não há exames">
            Digite os valores da sua bioimpedância. Os números ficam salvos aqui e seu professor
            acompanha sua evolução.
          </EmptyState>
        ) : (
          <EmptyState icone="trending_up" titulo="Nenhum exame ainda">
            Quando {primeiroNome(visao.nomeAluno)} enviar e confirmar um exame de bioimpedância, ele
            aparece aqui.
          </EmptyState>
        )
      ) : (
        <ul className="flex flex-col gap-8">
          {avaliacoes.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => aoAbrir(a.id)}
                className="flex w-full items-center gap-16 rounded-tile bg-bg-surface p-16 text-left active:bg-bg-surface-raised"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-8">
                  <span className="flex flex-wrap items-center gap-8">
                    <span className="text-body-strong text-text-primary">
                      {dataEmTexto(a.data)}
                    </span>
                    <Chip tom="success">Confirmada</Chip>
                  </span>
                  {a.aparelho && (
                    <span className="text-caption break-words text-text-secondary">
                      {a.aparelho}
                    </span>
                  )}
                  <Destaques avaliacao={a} />
                </span>
                <span className="shrink-0 text-text-secondary">
                  <Icon nome="chevron_right" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!doAluno && !vazio && (
        <Notice tom="neutral" titulo="Só leitura">
          O aluno envia e confirma os exames pelo app. Você vê só os confirmados.
        </Notice>
      )}
      {doAluno && !LEITURA_POR_IA && !vazio && (
        <p className="text-caption text-text-secondary">
          Você digita os valores do exame; o app calcula massa magra e % de água.
        </p>
      )}
      {doAluno && aoDigitar && (
        <BarraFixa>
          <Button onClick={aoDigitar}>{botao}</Button>
        </BarraFixa>
      )}
    </Tela>
  );
}
