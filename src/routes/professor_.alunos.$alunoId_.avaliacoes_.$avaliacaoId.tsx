import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { lerAvaliacoesDoAluno } from "@/features/avaliacoes/dados";
import { anterioresA } from "@/features/avaliacoes/logica";
import { ResultadoPage } from "@/features/avaliacoes/ResultadoPage";
import { exigirDestino } from "@/lib/sessao";

// Resultado de um exame confirmado do aluno, na visão do professor (regras 181 e 182, só leitura).
export const Route = createFileRoute("/professor_/alunos/$alunoId_/avaliacoes_/$avaliacaoId")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/professor"),
  loader: async ({ params }) => {
    const dados = await lerAvaliacoesDoAluno(params.alunoId);
    const avaliacao = dados?.avaliacoes.find((a) => a.id === params.avaliacaoId);
    if (!dados || !avaliacao) {
      throw redirect({
        to: "/professor/alunos/$alunoId/avaliacoes",
        params: { alunoId: params.alunoId },
        replace: true,
      });
    }
    return {
      aluno: dados.aluno,
      avaliacao,
      temAnterior: anterioresA(dados.avaliacoes, avaliacao.id).length > 0,
    };
  },
  staleTime: 0,
  component: function Resultado() {
    const navegar = useNavigate();
    const { aluno, avaliacao, temAnterior } = Route.useLoaderData();
    return (
      <ResultadoPage
        avaliacao={avaliacao}
        visao={{ tipo: "professor", nomeAluno: aluno.nome }}
        temAnterior={temAnterior}
        aoVoltar={() =>
          void navegar({
            to: "/professor/alunos/$alunoId/avaliacoes",
            params: { alunoId: aluno.id },
          })
        }
        aoComparar={() =>
          void navegar({
            to: "/professor/alunos/$alunoId/avaliacoes/$avaliacaoId/comparar",
            params: { alunoId: aluno.id, avaliacaoId: avaliacao.id },
          })
        }
      />
    );
  },
});
