import { BackButton, Icon, Tela } from "@/ui";
import type { FichaDoTreinoPassado, TreinoPassado } from "./dadosTreinoPassado";
import { CargaAoFimEmLeitura, ExercicioEmLeitura } from "./ExercicioEmLeitura";
import { detalheDaFicha } from "./logica";
import { chipDeHoje, exercicioComCarga, textoDoTreinoPassado, vezesFeita } from "./treinoPassado";
import { diaEMes } from "@/features/alunos/listaDeAlunos";

// Histórico detalhado do treino passado (regra 188): as mesmas telas para o aluno e para o
// professor (Figma "Aluno · Abas" 3b e "Professor · Acompanhar" 5). O professor vê o nome do aluno
// antes do texto de apoio. Sem menu inferior; só leitura.

/** Cartão tocável do Histórico: título, linhas de apoio e seta (lista de treinos e de fichas). */
export function CartaoDoHistorico({
  titulo,
  linhas,
  aoAbrir,
}: {
  titulo: string;
  linhas: string[];
  aoAbrir: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={aoAbrir}
        className="flex w-full items-center gap-12 rounded-card bg-bg-surface p-20 text-left"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-8">
          <span className="truncate text-title-sm text-text-primary">{titulo}</span>
          {linhas.map((l) => (
            <span key={l} className="text-body text-text-secondary">
              {l}
            </span>
          ))}
        </span>
        <span className="shrink-0 text-text-secondary">
          <Icon nome="chevron_right" />
        </span>
      </button>
    </li>
  );
}

/** Com o nome do aluno na frente quando quem lê é o professor. */
const comAluno = (professor: boolean, nome: string, texto: string) =>
  professor ? `${nome} · ${texto}` : texto;

/** O treino passado: período, treinos feitos e um cartão por ficha (Figma 3b · 4 e 5 · 3). */
export function TreinoPassadoPage({
  treino,
  professor = false,
  aoVoltar,
  aoAbrirFicha,
}: {
  treino: TreinoPassado;
  professor?: boolean;
  aoVoltar: () => void;
  aoAbrirFicha: (fichaId: string) => void;
}) {
  return (
    <Tela logo={false}>
      <BackButton onClick={aoVoltar} />
      <header className="flex flex-col gap-4">
        <h1 className="text-title-screen break-words">{treino.nome}</h1>
        <p className="text-body text-text-secondary">
          {comAluno(
            professor,
            treino.aluno.nome,
            textoDoTreinoPassado(treino.inicio, treino.fim, treino.semanas, treino.feitos),
          )}
        </p>
      </header>
      <ul className="flex flex-col gap-12" aria-label="Fichas">
        {treino.fichas.map((f) => (
          <CartaoDoHistorico
            key={f.id}
            titulo={`Ficha ${f.letra}`}
            linhas={[detalheDaFicha(f.nome, f.exercicios), vezesFeita(f.feitas)]}
            aoAbrir={() => aoAbrirFicha(f.id)}
          />
        ))}
      </ul>
    </Tela>
  );
}

/**
 * A ficha do treino passado em leitura (Figma 3b · 5 e 5 · 4): os exercícios como estavam no fim
 * do treino e a carga de cada um naquele momento, sem editar nem marcar.
 */
export function FichaDoTreinoPassadoPage({
  ficha,
  professor = false,
  aoVoltar,
}: {
  ficha: FichaDoTreinoPassado;
  professor?: boolean;
  aoVoltar: () => void;
}) {
  const { treino } = ficha;
  const meta = `${treino.nome} · ${diaEMes(treino.inicio)} – ${diaEMes(treino.fim)}`;
  return (
    <Tela logo={false}>
      <BackButton onClick={aoVoltar} />
      <header className="flex flex-col gap-8">
        <h1 className="text-display">Ficha {ficha.letra}</h1>
        <p className="text-body text-text-secondary">
          {detalheDaFicha(ficha.nome, ficha.exercicios.length)}
        </p>
        <p className="text-caption text-text-secondary">
          {comAluno(professor, ficha.aluno.nome, meta)}
        </p>
      </header>
      <ol className="flex flex-col gap-12">
        {ficha.exercicios.map((e, i) => (
          <ExercicioEmLeitura
            key={`${e.exercicioId}-${i}`}
            indice={i + 1}
            exercicio={e}
            carga={
              exercicioComCarga(e) && (
                <CargaAoFimEmLeitura
                  carga={e.cargaAoFim}
                  hoje={chipDeHoje(e.cargaAtual, e.cargaAoFim)}
                />
              )
            }
          />
        ))}
      </ol>
    </Tela>
  );
}
