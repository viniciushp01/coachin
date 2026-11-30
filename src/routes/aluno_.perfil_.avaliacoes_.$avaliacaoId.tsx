import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { lerMinhasAvaliacoes } from "@/features/avaliacoes/dados";
import { anterioresA } from "@/features/avaliacoes/logica";
import { ResultadoPage } from "@/features/avaliacoes/ResultadoPage";
import { exigirDestino } from "@/lib/sessao";

// Resultado de um exame confirmado do aluno (regras 181 e 182). Exame que não existe volta à lista.
export const Route = createFileRoute("/aluno_/perfil_/avaliacoes_/$avaliacaoId")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/aluno"),
  loader: async ({ params }) => {
    const lista = await lerMinhasAvaliacoes();
    const avaliacao = lista.find((a) => a.id === params.avaliacaoId);
    if (!avaliacao) {
      throw redirect({ to: "/aluno/perfil/avaliacoes", replace: true });
    }
    return { avaliacao, temAnterior: anterioresA(lista, avaliacao.id).length > 0 };
  },
  staleTime: 0,
  component: function Resultado() {
    const navegar = useNavigate();
    const { avaliacao, temAnterior } = Route.useLoaderData();
    return (
      <ResultadoPage
        avaliacao={avaliacao}
        visao={{ tipo: "aluno" }}
        temAnterior={temAnterior}
        aoVoltar={() => void navegar({ to: "/aluno/perfil/avaliacoes" })}
        aoComparar={() =>
          void navegar({
            to: "/aluno/perfil/avaliacoes/$avaliacaoId/comparar",
            params: { avaliacaoId: avaliacao.id },
          })
        }
      />
    );
  },
});
