import { createFileRoute } from "@tanstack/react-router";
import { ArquivadosPage } from "@/features/alunos/ArquivadosPage";
import { lerAlunos } from "@/features/alunos/listaDeAlunos";
import { exigirDestino } from "@/lib/sessao";

// Alunos arquivados pelo professor (regra 189). `staleTime: 0` relê ao voltar de uma reativação.
export const Route = createFileRoute("/professor_/arquivados")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/professor"),
  loader: async () => (await lerAlunos()).arquivados,
  staleTime: 0,
  component: function Arquivados() {
    return <ArquivadosPage linhas={Route.useLoaderData()} />;
  },
});
