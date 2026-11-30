import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { lerMinhasAvaliacoes } from "@/features/avaliacoes/dados";
import { ListaAvaliacoesPage } from "@/features/avaliacoes/ListaAvaliacoesPage";
import { exigirDestino } from "@/lib/sessao";

// Perfil > "Minhas avaliações": lista dos exames confirmados do aluno (regras 178 e 181).
export const Route = createFileRoute("/aluno_/perfil_/avaliacoes")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/aluno"),
  loader: () => lerMinhasAvaliacoes(),
  staleTime: 0,
  component: function Lista() {
    const navegar = useNavigate();
    return (
      <ListaAvaliacoesPage
        avaliacoes={Route.useLoaderData()}
        visao={{ tipo: "aluno" }}
        aoVoltar={() => void navegar({ to: "/aluno/perfil" })}
        aoAbrir={(avaliacaoId) =>
          void navegar({ to: "/aluno/perfil/avaliacoes/$avaliacaoId", params: { avaliacaoId } })
        }
        aoDigitar={() => void navegar({ to: "/aluno/perfil/avaliacoes/digitar" })}
      />
    );
  },
});
