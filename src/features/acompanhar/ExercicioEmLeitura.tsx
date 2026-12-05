import type { ReactNode } from "react";
import type { ExercicioDaFicha } from "@/features/aluno/dados";
import { textoDaCarga, textoDaSerie } from "@/features/aluno/logica";
import { diaEMes } from "@/features/alunos/listaDeAlunos";
import type { CargaAoFim } from "./treinoPassado";

/**
 * Um exercício da ficha em leitura (regras 69 e 188): número, nome, séries, repetições, descanso e
 * observação, sem editar nem marcar. O bloco de carga muda conforme a tela e vem em `carga`.
 */
export function ExercicioEmLeitura({
  indice,
  exercicio: e,
  carga,
}: {
  /** Posição na ficha, a partir de 1. */
  indice: number;
  exercicio: ExercicioDaFicha;
  carga?: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-12 rounded-card bg-bg-surface p-20">
      <div className="flex items-start gap-12">
        <span className="text-number-md text-text-secondary">{indice}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <p className="text-title-sm break-words text-text-primary">{e.nome}</p>
          <p className="text-body text-text-secondary">
            {textoDaSerie(e.series, e.reps, e.medida)}
            {e.descanso > 0 && ` · Descanso ${e.descanso} s`}
          </p>
        </div>
      </div>
      {e.observacao && (
        <div className="flex flex-col gap-4">
          <p className="text-overline text-text-secondary">Observação</p>
          <p className="text-body text-text-primary">{e.observacao}</p>
        </div>
      )}
      {carga}
    </li>
  );
}

function ValorDaCarga({ kg }: { kg: number }) {
  return (
    <p className="flex items-end gap-4">
      <span className="text-number-md text-text-primary">{textoDaCarga(kg)}</span>
      <span className="text-caption text-text-secondary">kg</span>
    </p>
  );
}

/** A carga atual do aluno (regra 69): "Carga", o valor e "Atualizada em dd/mm". */
export function CargaAtualEmLeitura({ carga }: { carga: { kg: number; dia: string } | null }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-overline text-text-secondary">Carga</p>
      {carga ? (
        <>
          <ValorDaCarga kg={carga.kg} />
          <p className="text-caption text-text-secondary">Atualizada em {diaEMes(carga.dia)}</p>
        </>
      ) : (
        <p className="text-number-md text-text-primary">—</p>
      )}
    </div>
  );
}

/**
 * A carga ao fim de um treino passado (regra 188): o valor, "Registrada em dd/mm" e, quando a
 * carga de hoje é outra, o chip "Hoje: X kg". Sem registro até o fim, só o aviso.
 */
export function CargaAoFimEmLeitura({
  carga,
  hoje,
}: {
  carga: CargaAoFim | null;
  /** Texto do chip ("Hoje: 55 kg"), ou nulo. */
  hoje: string | null;
}) {
  return (
    <div className="flex items-center gap-12 border-t border-border-subtle pt-16">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-overline text-text-secondary">Carga ao fim do treino</p>
        {carga ? (
          <>
            <ValorDaCarga kg={carga.kg} />
            <p className="text-caption text-text-secondary">Registrada em {diaEMes(carga.dia)}</p>
          </>
        ) : (
          <p className="text-caption text-text-secondary">
            Nenhuma carga registrada até o fim do treino
          </p>
        )}
      </div>
      {carga && hoje && (
        <span className="inline-flex h-32 shrink-0 items-center rounded-sm bg-bg-surface-raised px-12 text-caption text-text-primary">
          {hoje}
        </span>
      )}
    </div>
  );
}
