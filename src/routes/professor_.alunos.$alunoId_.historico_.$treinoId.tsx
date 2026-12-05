import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { lerTreinoPassado } from "@/features/acompanhar/dadosTreinoPassado";
import { TreinoPassadoPage } from "@/features/acompanhar/HistoricoDoTreino";
import { exigirDestino } from "@/lib/sessao";

// Treino passado do aluno com as fichas (regra 188), só leitura. Treino que não é passado, ou aluno
// sem acesso ativo, volta ao Histórico.
export const Route = createFileRoute("/professor_/alunos/$alunoId_/historico_/$treinoId")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/professor"),
  loader: async ({ params }) => {
    const treino = await lerTreinoPassado(params.alunoId, params.treinoId);
    if (!treino) {
      throw redirect({
        to: "/professor/alunos/$alunoId/historico",
        params: { alunoId: params.alunoId },
        replace: true,
      });
    }
    return treino;
  },
  staleTime: 0,
  component: function TreinoPassado() {
    const navegar = useNavigate();
    const treino = Route.useLoaderData();
    const { alunoId } = Route.useParams();
    return (
      <TreinoPassadoPage
        treino={treino}
        professor
        aoVoltar={() =>
          void navegar({ to: "/professor/alunos/$alunoId/historico", params: { alunoId } })
        }
        aoAbrirFicha={(diaId) =>
          void navegar({
            to: "/professor/alunos/$alunoId/historico/$treinoId/$diaId",
            params: { alunoId, treinoId: treino.id, diaId },
          })
        }
      />
    );
  },
});
