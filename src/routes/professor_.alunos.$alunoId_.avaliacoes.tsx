import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { lerAvaliacoesDoAluno } from "@/features/avaliacoes/dados";
import { ListaAvaliacoesPage } from "@/features/avaliacoes/ListaAvaliacoesPage";
import { exigirDestino } from "@/lib/sessao";

// Acompanhar > aluno > "Avaliações físicas": só leitura, só os exames confirmados (regra 181).
// Aluno sem acesso ativo volta à tela dele.
export const Route = createFileRoute("/professor_/alunos/$alunoId_/avaliacoes")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/professor"),
  loader: async ({ params }) => {
    const dados = await lerAvaliacoesDoAluno(params.alunoId);
    if (!dados) {
      throw redirect({
        to: "/professor/alunos/$alunoId",
        params: { alunoId: params.alunoId },
        replace: true,
      });
    }
    return dados;
  },
  staleTime: 0,
  component: function Lista() {
    const navegar = useNavigate();
    const { aluno, avaliacoes } = Route.useLoaderData();
    return (
      <ListaAvaliacoesPage
        avaliacoes={avaliacoes}
        visao={{ tipo: "professor", nomeAluno: aluno.nome }}
        aoVoltar={() =>
          void navegar({ to: "/professor/alunos/$alunoId", params: { alunoId: aluno.id } })
        }
        aoAbrir={(avaliacaoId) =>
          void navegar({
            to: "/professor/alunos/$alunoId/avaliacoes/$avaliacaoId",
            params: { alunoId: aluno.id, avaliacaoId },
          })
        }
      />
    );
  },
});
