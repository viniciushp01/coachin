import { primeiroNome } from "@/lib/listas";
import { diaEMes } from "./rascunho";

/** O treino ativo de quem recebe outro: até quando vai e se já passou do fim (regra 43). */
export type TreinoAtual = { fim: string; concluido: boolean };

function somarDias(data: string, dias: number) {
  const dia = new Date(`${data}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

/**
 * Início já preenchido em "Agendar novo treino" (regra 152 (2)): o dia seguinte ao fim do treino
 * ativo, ou amanhã se ele já está concluído. Sem treino atual, hoje (Criar treino, regra 73).
 */
export function inicioSugerido(hoje: string, atual: TreinoAtual | null | undefined) {
  if (!atual) return hoje;
  return atual.concluido ? somarDias(hoje, 1) : somarDias(atual.fim, 1);
}

export type ConfirmacaoDaTroca = { titulo: string; texto: string; confirmar: string };

/**
 * A folha antes de salvar um treino que começa antes do dia seguinte ao fim do ativo (regra 187;
 * Figma "Agendar novo treino · 2 e 3"). Nula quando salva direto: início depois do fim, treino atual
 * concluído ou sem treino atual. As datas são de calendário, no fuso do aluno (regra 115).
 */
export function confirmacaoDaTroca({
  inicio,
  hoje,
  atual,
  nome,
}: {
  inicio: string;
  hoje: string;
  atual: TreinoAtual | null | undefined;
  nome: string;
}): ConfirmacaoDaTroca | null {
  if (!atual || atual.concluido || inicio > atual.fim) return null;
  const quem = primeiroNome(nome);
  if (inicio <= hoje) {
    return {
      titulo: "Trocar o treino agora?",
      texto: `O treino atual de ${quem} vai para o Histórico agora e o novo já fica ativo.`,
      confirmar: "Trocar agora",
    };
  }
  return {
    titulo: "Trocar o treino antes do fim?",
    texto: `O treino atual de ${quem} ainda vai até ${diaEMes(atual.fim)}. O novo começa em ${diaEMes(inicio)} e substitui o atual nessa data.`,
    confirmar: "Agendar mesmo assim",
  };
}
