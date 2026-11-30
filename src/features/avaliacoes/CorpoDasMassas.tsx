import { numeroEmTexto, REGIOES, type IdDaRegiao, type ModoDoCorpo } from "./logica";

// Figura de frente: a direita do corpo fica à esquerda de quem olha. x, y, largura e altura em
// uma área de 220 x 300; o valor de cada região vai no centro da forma.
const FORMAS: Record<IdDaRegiao, { x: number; y: number; w: number; h: number }> = {
  braco_dir: { x: 6, y: 64, w: 44, h: 120 },
  tronco: { x: 58, y: 64, w: 104, h: 112 },
  braco_esq: { x: 170, y: 64, w: 44, h: 120 },
  perna_dir: { x: 58, y: 184, w: 50, h: 112 },
  perna_esq: { x: 112, y: 184, w: 50, h: 112 },
};

/**
 * Figura do corpo com a massa magra ou a gordura de cada uma das 5 regiões, em kg (Figma "Aluno ·
 * Avaliações", seção 3; regra 182). Massa magra em azul, gordura em laranja. Região sem valor fica
 * vazia ("—"), sem inventar número. O texto equivalente está no `aria-label`.
 */
export function CorpoDasMassas({
  modo,
  valores,
}: {
  modo: ModoDoCorpo;
  /** kg por região; ausente ou nulo = o exame não trouxe. */
  valores: Partial<Record<IdDaRegiao, number | null>>;
}) {
  const nome = modo === "magra" ? "Massa magra" : "Gordura";
  const cor = modo === "magra" ? "var(--color-status-info)" : "var(--color-text-brand)";
  const descricao = REGIOES.map((r) => {
    const v = valores[r.id];
    return `${r.rotulo} ${v === null || v === undefined ? "sem valor" : `${numeroEmTexto(v, 2)} kg`}`;
  }).join(", ");
  return (
    <div className="flex flex-col items-center gap-12">
      <svg
        viewBox="0 0 220 300"
        role="img"
        aria-label={`${nome} por região, em kg: ${descricao}`}
        className="h-auto w-full max-w-[220px]"
      >
        <circle cx="110" cy="32" r="26" fill="var(--color-bg-surface-raised)" />
        {REGIOES.map((r) => {
          const f = FORMAS[r.id];
          const v = valores[r.id];
          const tem = v !== null && v !== undefined;
          return (
            <g key={r.id}>
              <rect
                x={f.x}
                y={f.y}
                width={f.w}
                height={f.h}
                rx="14"
                fill={tem ? cor : "var(--color-bg-surface-raised)"}
                fillOpacity={tem ? 0.28 : 1}
                stroke={tem ? cor : "var(--color-border-default)"}
                strokeWidth="2"
              />
              <text
                x={f.x + f.w / 2}
                y={f.y + f.h / 2 + 5}
                textAnchor="middle"
                fontSize="15"
                fontWeight="600"
                fill="var(--color-text-primary)"
              >
                {tem ? numeroEmTexto(v, 2) : "—"}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="text-center text-caption text-text-secondary">
        {nome} por região, em kg.
        {modo === "gordura" && " Este valor é estimado pelo aparelho."}
      </p>
    </div>
  );
}
