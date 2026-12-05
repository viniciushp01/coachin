import { createFileRoute, redirect } from "@tanstack/react-router";
import { AlunoArquivadoPage } from "@/features/alunos/AlunoArquivadoPage";
import { AlunoComConvitePage } from "@/features/alunos/AlunoComConvitePage";
import { AlunoVinculadoPage } from "@/features/alunos/AlunoVinculadoPage";
import { lerTelaDoAluno } from "@/features/alunos/alunoVinculado";
import { exigirDestino } from "@/lib/sessao";

// Tela do aluno, só para o professor dono (RLS): a do convite (regras 55, 58 e 102) ou a do aluno
// vinculado (regra 68) ou a do arquivado (regra 189), pelo status do vínculo. Aluno que não é dele
// volta à lista.
export const Route = createFileRoute("/professor_/alunos/$alunoId")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/professor"),
  loader: async ({ params }) => {
    const tela = await lerTelaDoAluno(params.alunoId);
    if (!tela) throw redirect({ to: "/professor", replace: true });
    return tela;
  },
  staleTime: 0,
  component: function TelaDoAluno() {
    const tela = Route.useLoaderData();
    if (tela.tela === "convite") return <AlunoComConvitePage {...tela.dados} />;
    if (tela.tela === "arquivado") return <AlunoArquivadoPage aluno={tela.dados} />;
    return <AlunoVinculadoPage aluno={tela.dados} />;
  },
});
