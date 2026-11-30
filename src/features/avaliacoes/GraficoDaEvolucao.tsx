import { diaEMesEmTexto, marcasDoEixo, numeroEmTexto, variacaoComSinal } from "./logica";
import type { PontoDaSerie } from "./dados";

export type ModoDoGrafico = "variacao" | "valores";

const L = 340;
const A = 210;
const MARGEM = { esq: 44, dir: 20, topo: 24, base: 30 };

/**
 * Gráfico de linha com duas séries (Figma "Aluno · Avaliações", seção 3; regra 186): massa de
 * gordura em laranja (círculo) e massa magra em azul (quadrado), com legenda. "Variação" mostra em
 * kg quanto mudaram desde o exame base; "Valores", os kg de cada exame. Sem julgamento. O texto
 * equivalente está no `aria-label`. Exame sem a medida deixa um vazio na linha.
 */
export function GraficoDaEvolucao({
  pontos,
  modo,
}: {
  pontos: PontoDaSerie[];
  modo: ModoDoGrafico;
}) {
  const gordura = pontos.map((p) => (modo === "variacao" ? p.variacaoGordura : p.gordura));
  const magra = pontos.map((p) => (modo === "variacao" ? p.variacaoMagra : p.magra));
  const todos = [...gordura, ...magra].filter((v): v is number => v !== null);
  const baixo = Math.min(...todos, modo === "variacao" ? 0 : Infinity);
  const alto = Math.max(...todos, modo === "variacao" ? 0 : -Infinity);
  const marcas = marcasDoEixo(Number.isFinite(baixo) ? baixo : 0, Number.isFinite(alto) ? alto : 1);
  const minimo = marcas[0]!;
  const maximo = marcas[marcas.length - 1]!;
  const x = (i: number) =>
    pontos.length === 1
      ? L / 2
      : MARGEM.esq + (i * (L - MARGEM.esq - MARGEM.dir)) / (pontos.length - 1);
  const y = (v: number) =>
    MARGEM.topo + ((maximo - v) * (A - MARGEM.topo - MARGEM.base)) / (maximo - minimo);
  const texto = (v: number) => (modo === "variacao" ? variacaoComSinal(v) : numeroEmTexto(v, 1));

  const descricao = (nome: string, valores: (number | null)[]) =>
    `${nome}: ${pontos
      .map(
        (p, i) =>
          `${diaEMesEmTexto(p.data)} ${valores[i] === null ? "sem valor" : texto(valores[i]!)}`,
      )
      .join(", ")}`;

  const linha = (valores: (number | null)[]) => {
    // Interrompe a linha onde falta valor.
    let d = "";
    let aberto = false;
    valores.forEach((v, i) => {
      if (v === null) {
        aberto = false;
        return;
      }
      d += `${aberto ? "L" : "M"}${x(i)} ${y(v)} `;
      aberto = true;
    });
    return d.trim();
  };

  return (
    <div className="flex flex-col gap-12">
      <svg
        viewBox={`0 0 ${L} ${A}`}
        role="img"
        aria-label={`${modo === "variacao" ? "Variação desde o exame base, em kg" : "Valores de cada exame, em kg"}. ${descricao("Massa de gordura", gordura)}. ${descricao("Massa magra", magra)}.`}
        className="h-auto w-full"
      >
        {marcas.map((m) => (
          <g key={m}>
            <line
              x1={MARGEM.esq}
              x2={L - MARGEM.dir}
              y1={y(m)}
              y2={y(m)}
              stroke={
                modo === "variacao" && m === 0
                  ? "var(--color-border-strong)"
                  : "var(--color-border-subtle)"
              }
              strokeWidth="1"
            />
            <text
              x={MARGEM.esq - 8}
              y={y(m) + 4}
              textAnchor="end"
              fontSize="11"
              fill="var(--color-text-secondary)"
            >
              {modo === "variacao" ? variacaoComSinal(m, 0) : numeroEmTexto(m, 0)}
            </text>
          </g>
        ))}
        {pontos.map((p, i) => (
          <text
            key={p.id}
            x={x(i)}
            y={A - 8}
            textAnchor="middle"
            fontSize="11"
            fill="var(--color-text-secondary)"
          >
            {diaEMesEmTexto(p.data)}
          </text>
        ))}
        <path
          d={linha(gordura)}
          fill="none"
          stroke="var(--color-text-brand)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d={linha(magra)}
          fill="none"
          stroke="var(--color-status-info)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {gordura.map((v, i) =>
          v === null ? null : (
            <g key={`g${pontos[i]!.id}`}>
              <circle cx={x(i)} cy={y(v)} r="5" fill="var(--color-text-brand)" />
              <text
                x={x(i)}
                y={y(v) - 10}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="var(--color-text-primary)"
              >
                {texto(v)}
              </text>
            </g>
          ),
        )}
        {magra.map((v, i) =>
          v === null ? null : (
            <g key={`m${pontos[i]!.id}`}>
              <rect
                x={x(i) - 4.5}
                y={y(v) - 4.5}
                width="9"
                height="9"
                fill="var(--color-status-info)"
              />
              <text
                x={x(i)}
                y={y(v) + 20}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="var(--color-text-primary)"
              >
                {texto(v)}
              </text>
            </g>
          ),
        )}
      </svg>
      <ul className="flex flex-wrap gap-x-24 gap-y-8 text-caption text-text-secondary">
        <li className="flex items-center gap-8">
          <svg width="12" height="12" aria-hidden="true">
            <circle cx="6" cy="6" r="5" fill="var(--color-text-brand)" />
          </svg>
          Massa de gordura
        </li>
        <li className="flex items-center gap-8">
          <svg width="12" height="12" aria-hidden="true">
            <rect x="1" y="1" width="10" height="10" fill="var(--color-status-info)" />
          </svg>
          Massa magra
        </li>
      </ul>
    </div>
  );
}
