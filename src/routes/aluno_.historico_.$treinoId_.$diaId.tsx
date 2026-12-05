import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { FichaDoTreinoPassadoPage } from "@/features/acompanhar/HistoricoDoTreino";
import { lerFichaDoTreinoPassadoDoAluno } from "@/features/aluno/dadosAbas";
import { exigirDestino } from "@/lib/sessao";

// Ficha de um treino passado, só leitura, com a carga ao fim do treino (regra 188).
export const Route = createFileRoute("/aluno_/historico_/$treinoId_/$diaId")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/aluno"),
  loader: async ({ params }) => {
    const ficha = await lerFichaDoTreinoPassadoDoAluno(params.treinoId, params.diaId);
    if (!ficha) throw redirect({ to: "/aluno/historico", replace: true });
    return ficha;
  },
  staleTime: 0,
  component: function FichaDoTreinoPassado() {
    const navegar = useNavigate();
    const { treinoId } = Route.useParams();
    return (
      <FichaDoTreinoPassadoPage
        ficha={Route.useLoaderData()}
        aoVoltar={() => void navegar({ to: "/aluno/historico/$treinoId", params: { treinoId } })}
      />
    );
  },
});
