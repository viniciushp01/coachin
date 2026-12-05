import { useNavigate } from "@tanstack/react-router";
import type { TreinoAnterior } from "@/features/acompanhar/dados";
import { fichasDoTreino, periodoDoTreino } from "@/features/acompanhar/logica";
import { CartaoDoHistorico } from "@/features/acompanhar/HistoricoDoTreino";
import { EmptyState, Tela } from "@/ui";
import { MenuDoAluno } from "./MenuDoAluno";

/**
 * Histórico do aluno (Figma "Histórico · 2 Vazio" e "3b · 3 Lista"; regras 68 e 188): os treinos
 * anteriores, do mais novo para o mais antigo. O toque abre o treino com as fichas.
 */
export function HistoricoAlunoPage({ treinos }: { treinos: TreinoAnterior[] }) {
  const navegar = useNavigate();
  return (
    <Tela menu>
      <header className="flex flex-col gap-4">
        <h1 className="text-title-screen">Histórico</h1>
        {treinos.length > 0 && (
          <p className="text-body text-text-secondary">Toque em um treino para ver as fichas</p>
        )}
      </header>
      {treinos.length === 0 ? (
        <EmptyState icone="history" titulo="Nenhum treino anterior">
          Quando um novo treino for ativado, o atual aparece aqui.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-12" aria-label="Treinos anteriores">
          {treinos.map((t) => (
            <CartaoDoHistorico
              key={t.id}
              titulo={t.nome}
              linhas={[periodoDoTreino(t.inicio, t.fim, t.semanas), fichasDoTreino(t.letras)]}
              aoAbrir={() =>
                void navegar({ to: "/aluno/historico/$treinoId", params: { treinoId: t.id } })
              }
            />
          ))}
        </ul>
      )}
      <MenuDoAluno ativa="historico" />
    </Tela>
  );
}
