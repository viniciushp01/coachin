import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { TreinoPassadoPage } from "@/features/acompanhar/HistoricoDoTreino";
import { lerTreinoPassadoDoAluno } from "@/features/aluno/dadosAbas";
import { exigirDestino } from "@/lib/sessao";

// Treino passado com as fichas (regra 188). Exige conexão (regra 116). Treino que não é passado
// (o ativo, ou de outra pessoa) volta ao Histórico.
export const Route = createFileRoute("/aluno_/historico_/$treinoId")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/aluno"),
  loader: async ({ params }) => {
    const treino = await lerTreinoPassadoDoAluno(params.treinoId);
    if (!treino) throw redirect({ to: "/aluno/historico", replace: true });
    return treino;
  },
  staleTime: 0,
  component: function TreinoPassado() {
    const navegar = useNavigate();
    const treino = Route.useLoaderData();
    return (
      <TreinoPassadoPage
        treino={treino}
        aoVoltar={() => void navegar({ to: "/aluno/historico" })}
        aoAbrirFicha={(diaId) =>
          void navegar({
            to: "/aluno/historico/$treinoId/$diaId",
            params: { treinoId: treino.id, diaId },
          })
        }
      />
    );
  },
});
