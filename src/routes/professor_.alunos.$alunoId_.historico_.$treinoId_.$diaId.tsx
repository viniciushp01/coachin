import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { lerFichaDoTreinoPassado } from "@/features/acompanhar/dadosTreinoPassado";
import { FichaDoTreinoPassadoPage } from "@/features/acompanhar/HistoricoDoTreino";
import { exigirDestino } from "@/lib/sessao";

// Ficha de um treino passado do aluno, só leitura, com a carga ao fim do treino (regra 188).
export const Route = createFileRoute("/professor_/alunos/$alunoId_/historico_/$treinoId_/$diaId")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/professor"),
  loader: async ({ params }) => {
    const ficha = await lerFichaDoTreinoPassado(params.alunoId, params.treinoId, params.diaId);
    if (!ficha) {
      throw redirect({
        to: "/professor/alunos/$alunoId/historico",
        params: { alunoId: params.alunoId },
        replace: true,
      });
    }
    return ficha;
  },
  staleTime: 0,
  component: function FichaDoTreinoPassado() {
    const navegar = useNavigate();
    const { alunoId, treinoId } = Route.useParams();
    return (
      <FichaDoTreinoPassadoPage
        ficha={Route.useLoaderData()}
        professor
        aoVoltar={() =>
          void navegar({
            to: "/professor/alunos/$alunoId/historico/$treinoId",
            params: { alunoId, treinoId },
          })
        }
      />
    );
  },
});
