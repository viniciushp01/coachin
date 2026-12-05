import { useNavigate } from "@tanstack/react-router";
import { EmptyState, Tela } from "@/ui";
import { Cabecalho } from "./Cabecalho";
import type { AlunoAcompanhado, TreinoAnterior } from "./dados";
import { fichasDoTreino, periodoDoTreino } from "./logica";
import { CartaoDoHistorico } from "./HistoricoDoTreino";

/**
 * Histórico de treinos do aluno (Figma "5 · 2 Lista"; regras 68 e 188): os treinos encerrados,
 * do mais novo para o mais antigo, com período, semanas e fichas. O toque abre o treino.
 */
export function HistoricoPage({
  aluno,
  treinos,
}: {
  aluno: AlunoAcompanhado;
  treinos: TreinoAnterior[];
}) {
  const navegar = useNavigate();
  return (
    <Tela logo={false}>
      <Cabecalho
        titulo="Histórico"
        apoio={aluno.nome}
        aoVoltar={() =>
          void navegar({ to: "/professor/alunos/$alunoId", params: { alunoId: aluno.id } })
        }
      />
      {treinos.length === 0 ? (
        <EmptyState icone="history" titulo="Nenhum treino anterior">
          Quando um treino for substituído por outro, ele aparece aqui.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-12" aria-label="Treinos anteriores">
          {treinos.map((t) => (
            <CartaoDoHistorico
              key={t.id}
              titulo={t.nome}
              linhas={[periodoDoTreino(t.inicio, t.fim, t.semanas), fichasDoTreino(t.letras)]}
              aoAbrir={() =>
                void navegar({
                  to: "/professor/alunos/$alunoId/historico/$treinoId",
                  params: { alunoId: aluno.id, treinoId: t.id },
                })
              }
            />
          ))}
        </ul>
      )}
    </Tela>
  );
}
