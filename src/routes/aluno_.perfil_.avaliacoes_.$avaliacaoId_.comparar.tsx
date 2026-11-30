import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ComparativoPage } from "@/features/avaliacoes/ComparativoPage";
import { lerMinhasAvaliacoes } from "@/features/avaliacoes/dados";
import { anterioresA } from "@/features/avaliacoes/logica";
import { exigirDestino } from "@/lib/sessao";

// Comparativo do aluno (regras 183 e 186). Sem exame anterior, volta ao resultado.
export const Route = createFileRoute("/aluno_/perfil_/avaliacoes_/$avaliacaoId_/comparar")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/aluno"),
  loader: async ({ params }) => {
    const avaliacoes = await lerMinhasAvaliacoes();
    if (!avaliacoes.some((a) => a.id === params.avaliacaoId)) {
      throw redirect({ to: "/aluno/perfil/avaliacoes", replace: true });
    }
    if (anterioresA(avaliacoes, params.avaliacaoId).length === 0) {
      throw redirect({
        to: "/aluno/perfil/avaliacoes/$avaliacaoId",
        params: { avaliacaoId: params.avaliacaoId },
        replace: true,
      });
    }
    return avaliacoes;
  },
  staleTime: 0,
  component: function Comparar() {
    const navegar = useNavigate();
    const { avaliacaoId } = Route.useParams();
    return (
      <ComparativoPage
        avaliacoes={Route.useLoaderData()}
        atualId={avaliacaoId}
        aoVoltar={() =>
          void navegar({ to: "/aluno/perfil/avaliacoes/$avaliacaoId", params: { avaliacaoId } })
        }
      />
    );
  },
});
