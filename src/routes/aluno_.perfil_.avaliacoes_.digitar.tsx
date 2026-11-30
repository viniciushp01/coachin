import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { lerHojeDoAluno } from "@/features/avaliacoes/dados";
import { DigitarPage } from "@/features/avaliacoes/DigitarPage";
import { exigirDestino } from "@/lib/sessao";

// Digitar os valores do exame (regras 180 e 182): o exame já entra confirmado.
export const Route = createFileRoute("/aluno_/perfil_/avaliacoes_/digitar")({
  beforeLoad: ({ context }) => exigirDestino(context.queryClient, "/aluno"),
  loader: () => lerHojeDoAluno(),
  staleTime: 0,
  component: function Digitar() {
    const navegar = useNavigate();
    return (
      <DigitarPage
        hoje={Route.useLoaderData()}
        aoVoltar={() => void navegar({ to: "/aluno/perfil/avaliacoes" })}
        aoSalvo={() => void navegar({ to: "/aluno/perfil/avaliacoes", replace: true })}
      />
    );
  },
});
