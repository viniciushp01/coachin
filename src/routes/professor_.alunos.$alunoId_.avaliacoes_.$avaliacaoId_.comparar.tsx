import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ComparativoPage } from "@/features/avaliacoes/ComparativoPage";
import { lerAvaliacoesDoAluno } from "@/features/avaliacoes/dados";
import { anterioresA } from "@/features/avaliacoes/logica";
import { exigirDestino } from "@/lib/sessao";

// Comparativo na visão do professor (regras 183 e 186, só leitura).
export const Route = createFileRoute(
  "/professor_/alunos/$alunoId_/avaliacoes_/$avaliacaoId_/comparar",
)({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/professor"),
  loader: async ({ params }) => {
    const dados = await lerAvaliacoesDoAluno(params.alunoId);
    if (!dados || !dados.avaliacoes.some((a) => a.id === params.avaliacaoId)) {
      throw redirect({
        to: "/professor/alunos/$alunoId/avaliacoes",
        params: { alunoId: params.alunoId },
        replace: true,
      });
    }
    if (anterioresA(dados.avaliacoes, params.avaliacaoId).length === 0) {
      throw redirect({
        to: "/professor/alunos/$alunoId/avaliacoes/$avaliacaoId",
        params: { alunoId: params.alunoId, avaliacaoId: params.avaliacaoId },
        replace: true,
      });
    }
    return dados.avaliacoes;
  },
  staleTime: 0,
  component: function Comparar() {
    const navegar = useNavigate();
    const { alunoId, avaliacaoId } = Route.useParams();
    return (
      <ComparativoPage
        avaliacoes={Route.useLoaderData()}
        atualId={avaliacaoId}
        aoVoltar={() =>
          void navegar({
            to: "/professor/alunos/$alunoId/avaliacoes/$avaliacaoId",
            params: { alunoId, avaliacaoId },
          })
        }
      />
    );
  },
});
