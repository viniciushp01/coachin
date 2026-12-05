import { useRouter } from "@tanstack/react-router";
import { diaEMes } from "@/features/alunos/listaDeAlunos";
import { BackButton, Tela } from "@/ui";
import type { FichaEmLeitura } from "./dados";
import { CargaAtualEmLeitura, ExercicioEmLeitura } from "./ExercicioEmLeitura";
import { detalheDaFicha, situacaoDoTreino } from "./logica";

/**
 * Ficha do aluno em modo leitura (Figma "Calendário · 4 Ficha (só leitura)"; regra 69): séries,
 * repetições, descanso, observação e a carga do aluno, sem editar nem marcar.
 */
export function FichaEmLeituraPage({
  ficha,
  feitaEm,
}: {
  ficha: FichaEmLeitura;
  /** Dia em que o aluno fez a ficha, "aaaa-mm-dd"; vem do painel do dia. */
  feitaEm?: string;
}) {
  const router = useRouter();
  const voltar = () => router.history.back();
  const { aluno, treino } = ficha;

  if (ficha.removida) {
    return (
      <Tela logo={false}>
        <BackButton onClick={voltar} />
        <p className="text-body text-text-secondary">Esta ficha foi removida do treino.</p>
      </Tela>
    );
  }

  return (
    <Tela logo={false}>
      <BackButton onClick={voltar} />
      <header className="flex flex-col gap-8">
        <p className="text-overline text-text-secondary">
          {feitaEm ? `Feita em ${diaEMes(feitaEm)}` : "Ficha"}
        </p>
        <h1 className="text-title-screen">Ficha {ficha.letra}</h1>
        <p className="text-body text-text-secondary">
          {detalheDaFicha(ficha.nome, ficha.exercicios.length)}
        </p>
        <p className="truncate text-caption text-text-secondary">
          {situacaoDoTreino(treino.nome, treino.inicio, treino.fim, feitaEm ?? aluno.hoje)}
        </p>
        <p className="text-caption text-text-secondary">{aluno.nome} · só leitura</p>
      </header>

      <ol className="flex flex-col gap-12">
        {ficha.exercicios.map((e, i) => (
          <ExercicioEmLeitura
            key={`${e.exercicioId}-${i}`}
            indice={i + 1}
            exercicio={e}
            carga={e.modoDeCarga !== "none" && <CargaAtualEmLeitura carga={e.carga} />}
          />
        ))}
      </ol>
    </Tela>
  );
}
