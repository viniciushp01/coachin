import { useState, type ReactNode } from "react";
import { BackButton, BarraFixa, Button, Chip, Notice, SegmentedControl, Tela } from "@/ui";
import { CorpoDasMassas } from "./CorpoDasMassas";
import type { VisaoDaAvaliacao } from "./ListaAvaliacoesPage";
import {
  dataEmTexto,
  DEFINICOES,
  faixaEmTexto,
  METRICA_DA_REGIAO,
  medidaEmTexto,
  type ModoDoCorpo,
  numeroEmTexto,
  situacaoNaFaixa,
  TEXTO_DA_FAIXA,
  type Avaliacao,
} from "./logica";

const COMPOSICAO = [
  "agua_total_l",
  "proteina_kg",
  "minerais_kg",
  "massa_gordura_kg",
  "massa_magra_kg",
  "agua_pct",
  "peso_kg",
] as const;

const OUTRAS = [
  "tmb_kcal",
  "imc",
  "gordura_visceral",
  "rcq",
  "grau_obesidade_pct",
  "pontuacao",
  "peso_ideal_kg",
  "controle_peso_kg",
  "controle_gordura_kg",
  "controle_muscular_kg",
] as const;

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-8">
      <h2 className="text-overline text-text-secondary">{titulo}</h2>
      {children}
    </section>
  );
}

/** Uma medida com rótulo, faixa do aparelho, valor e a situação na faixa. */
function LinhaDaMedida({ avaliacao, metrica }: { avaliacao: Avaliacao; metrica: string }) {
  const m = avaliacao.medidas[metrica];
  if (!m) return null;
  const faixa = faixaEmTexto(metrica, m);
  const situacao = situacaoNaFaixa(m);
  const apoio = m.origem === "calculado" ? "Calculado pelo app" : faixa;
  return (
    <div className="flex items-center justify-between gap-12 rounded-tile bg-bg-surface p-16">
      <div className="flex min-w-0 flex-col gap-2">
        <p className="text-body-strong break-words text-text-primary">
          {DEFINICOES[metrica]?.rotulo ?? metrica}
        </p>
        {apoio && <p className="text-caption text-text-secondary">{apoio}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-4">
        <p className="text-body-strong text-text-primary">{medidaEmTexto(metrica, m)}</p>
        {situacao && m.origem !== "calculado" && (
          <Chip tom={situacao === "na" ? "success" : "warning"}>{TEXTO_DA_FAIXA[situacao]}</Chip>
        )}
      </div>
    </div>
  );
}

/**
 * Resultado de um exame confirmado (Figma "Aluno · Avaliações" seção 3 e "Professor · Avaliações"
 * seção 2; regras 181 e 182): resumo, corpo com a massa magra ou a gordura por região, composição e
 * outras medidas. Medida ausente não aparece (nada é inventado). "Comparar exames" só habilita com
 * um exame anterior (regra 186).
 */
export function ResultadoPage({
  avaliacao,
  visao,
  temAnterior,
  aoVoltar,
  aoComparar,
}: {
  avaliacao: Avaliacao;
  visao: VisaoDaAvaliacao;
  /** Existe um exame confirmado anterior a este para comparar. */
  temAnterior: boolean;
  aoVoltar: () => void;
  aoComparar: () => void;
}) {
  const [modo, setModo] = useState<ModoDoCorpo>("magra");
  const { medidas } = avaliacao;
  const musculo = medidas["musculo_esqueletico_kg"]
    ? "musculo_esqueletico_kg"
    : medidas["musculo_total_kg"]
      ? "musculo_total_kg"
      : null;
  const resumo = ["gordura_pct", musculo, "peso_kg"].filter(
    (k): k is string => k !== null && medidas[k] !== undefined,
  );
  const temRegioes = (["magra", "gordura"] as const).some((mo) =>
    Object.values(METRICA_DA_REGIAO[mo]).some((k) => medidas[k]),
  );
  const valores = Object.fromEntries(
    Object.entries(METRICA_DA_REGIAO[modo]).map(([regiao, chave]) => [
      regiao,
      medidas[chave]?.valor ?? null,
    ]),
  );
  const temOutras = OUTRAS.some((k) => medidas[k]);
  const temComposicao = COMPOSICAO.some((k) => medidas[k]);
  return (
    <Tela barra="um" logo={false}>
      <BackButton onClick={aoVoltar} />
      <header className="flex flex-col gap-4">
        <h1 className="text-title-screen break-words">
          Avaliação de {dataEmTexto(avaliacao.data)}
        </h1>
        <p className="text-body break-words text-text-secondary">
          {visao.tipo === "professor"
            ? `${visao.nomeAluno}${avaliacao.aparelho ? ` · ${avaliacao.aparelho}` : ""}`
            : `${avaliacao.aparelho ? `${avaliacao.aparelho} · ` : ""}exame confirmado`}
        </p>
      </header>
      {resumo.length > 0 && (
        <Bloco titulo="Resumo">
          <dl className="flex gap-8">
            {resumo.map((chave) => {
              const m = medidas[chave]!;
              const d = DEFINICOES[chave]!;
              return (
                <div
                  key={chave}
                  className="flex min-w-0 flex-1 flex-col-reverse gap-4 rounded-tile bg-bg-surface p-16"
                >
                  <dt className="text-caption break-words text-text-secondary">{d.rotulo}</dt>
                  <dd className="text-number-md text-text-primary">
                    {numeroEmTexto(m.valor, d.casas)}
                    {d.unidade === "%" ? "%" : ` ${d.unidade}`}
                  </dd>
                </div>
              );
            })}
          </dl>
        </Bloco>
      )}
      {temRegioes && (
        <Bloco titulo="Onde estão as massas">
          <div className="flex flex-col gap-16 rounded-card bg-bg-surface p-20">
            <SegmentedControl
              rotulo="Mostrar"
              opcoes={[
                { valor: "magra", rotulo: "Massa magra" },
                { valor: "gordura", rotulo: "Gordura" },
              ]}
              valor={modo}
              aoMudar={setModo}
            />
            <CorpoDasMassas modo={modo} valores={valores} />
          </div>
        </Bloco>
      )}
      {temComposicao && (
        <Bloco titulo="Composição">
          <div className="flex flex-col gap-8">
            {COMPOSICAO.map((k) => (
              <LinhaDaMedida key={k} avaliacao={avaliacao} metrica={k} />
            ))}
          </div>
        </Bloco>
      )}
      {temOutras && (
        <Bloco titulo="Outras medidas">
          <div className="flex flex-col gap-8">
            {OUTRAS.map((k) => (
              <LinhaDaMedida key={k} avaliacao={avaliacao} metrica={k} />
            ))}
          </div>
        </Bloco>
      )}
      {!temAnterior && (
        <Notice tom="neutral" titulo="Só um exame por enquanto">
          Com um segundo exame confirmado você compara a evolução aqui.
        </Notice>
      )}
      <BarraFixa>
        <Button variante="secondary" disabled={!temAnterior} onClick={aoComparar}>
          Comparar exames
        </Button>
      </BarraFixa>
    </Tela>
  );
}
