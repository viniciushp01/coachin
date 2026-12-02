import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { CriarTreinoPage, type PassoDoTreino } from "@/features/treino/CriarTreinoPage";
import { lerTreinoParaEditar } from "@/features/treino/treinoParaEditar";
import { exigirDestino } from "@/lib/sessao";

const PASSOS: readonly PassoDoTreino[] = [
  "dados",
  "fichas",
  "ficha",
  "adicionar",
  "novo-exercicio",
  "ajustar-exercicio",
  "ocultos",
];

// Alterar treino agendado (regras 118 e 152 (3)): abre nas fichas, com a linha "Dados do treino".
// Mudar o início para antes do fim do ativo pergunta antes de salvar (regra 187).
export const Route = createFileRoute("/professor_/alunos/$alunoId_/alterar-agendado")({
  validateSearch: (busca: Record<string, unknown>): { passo?: PassoDoTreino } =>
    PASSOS.includes(busca.passo as PassoDoTreino) ? { passo: busca.passo as PassoDoTreino } : {},
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/professor"),
  loader: async ({ params }) => {
    const leitura = await lerTreinoParaEditar(params.alunoId, new Date(), "agendado");
    if (!leitura) {
      throw redirect({
        to: "/professor/alunos/$alunoId",
        params: { alunoId: params.alunoId },
        replace: true,
      });
    }
    return leitura;
  },
  // Relê ao entrar, para abrir a versão atual, mas não a cada passo.
  shouldReload: ({ cause }) => cause !== "stay",
  component: function AlterarAgendado() {
    const { aluno, treino } = Route.useLoaderData();
    const { passo = "fichas" } = Route.useSearch();
    const navegar = Route.useNavigate();
    const router = useRouter();
    return (
      <CriarTreinoPage
        aluno={aluno}
        treino={treino}
        modo="alterar"
        passo={passo}
        irPara={(proximo) => void navegar({ search: { passo: proximo } })}
        voltar={() => router.history.back({ ignoreBlocker: true })}
      />
    );
  },
});
