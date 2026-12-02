import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { erroDaResposta } from "@/lib/erros";
import { rpc } from "@/lib/rpc";
import { Button, Notice, Sheet, useToast } from "@/ui";
import type { TreinoAgendado } from "./alunoVinculado";
import { diaEMes } from "./listaDeAlunos";

type AvisoDoAgendadoProps = {
  alunoId: string;
  agendado: TreinoAgendado;
  /** Com treino atual, a folha de cancelar lembra que ele continua (regras 75 e 152 (4)). */
  temTreinoAtual: boolean;
};

/**
 * "Próximo treino agendado" com "Alterar treino agendado" e "Cancelar agendamento", em contorno
 * (regras 75, 106, 118 e 152 (3 e 4); Figma "Professor · Treino", seção 8, "Aluno · 5").
 */
export function AvisoDoAgendado({ alunoId, agendado, temTreinoAtual }: AvisoDoAgendadoProps) {
  const navegar = useNavigate();
  const router = useRouter();
  const mostrarToast = useToast();
  const [cancelando, setCancelando] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function cancelar() {
    setEnviando(true);
    try {
      await rpc("cancel_scheduled_workout", { p_workout_id: agendado.id });
      setCancelando(false);
      mostrarToast("success", "Agendamento cancelado.");
      await router.invalidate();
    } catch (causa) {
      mostrarToast("error", erroDaResposta(causa).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <Notice tom="info" titulo="Próximo treino agendado">
        {agendado.nome} começa em {diaEMes(agendado.inicio)}. Só você vê até lá.
      </Notice>
      <Button
        variante="secondary"
        onClick={() =>
          void navegar({ to: "/professor/alunos/$alunoId/alterar-agendado", params: { alunoId } })
        }
      >
        Alterar treino agendado
      </Button>
      <Button variante="secondary" onClick={() => setCancelando(true)}>
        Cancelar agendamento
      </Button>
      <Sheet
        aberta={cancelando}
        aoFechar={() => setCancelando(false)}
        titulo="Cancelar o treino agendado?"
        acoes={
          <>
            <Button onClick={() => setCancelando(false)}>Manter agendamento</Button>
            <Button variante="secondary" disabled={enviando} onClick={() => void cancelar()}>
              Cancelar agendamento
            </Button>
          </>
        }
      >
        {temTreinoAtual && (
          <p className="text-body text-text-secondary">O treino atual continua ativo.</p>
        )}
      </Sheet>
    </>
  );
}
