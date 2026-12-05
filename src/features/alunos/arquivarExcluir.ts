import { ErroApp, erroDaResposta, type CodigoErro } from "@/lib/erros";
import { primeiroNome } from "@/lib/listas";
import { rpc } from "@/lib/rpc";

/** O que o "⋯" da tela do aluno oferece (regra 189): ativo arquiva; quem não aceitou, exclui. */
export type AcaoDoMenu = "arquivar" | "excluir";

export const arquivarAluno = (alunoId: string) => rpc("archive_student", { p_student_id: alunoId });
export const reativarAluno = (alunoId: string) =>
  rpc("unarchive_student", { p_student_id: alunoId });
export const excluirAluno = (alunoId: string) => rpc("delete_student", { p_student_id: alunoId });

/** O código e a mensagem do erro, com o nome no lugar de "Este aluno" (regra 144: sem pronome). */
export function erroComNome(
  causa: unknown,
  nome: string,
): { codigo: CodigoErro; mensagem: string } {
  const erro = causa instanceof ErroApp ? causa : erroDaResposta(causa);
  const quem = primeiroNome(nome);
  const porNome: Record<string, string> = {
    student_has_other_teacher: `${quem} já está com outro professor. Não dá para reativar.`,
    student_already_active: `${quem} já aceitou o convite. Use Arquivar aluno.`,
    student_already_listed: `${quem} já está na sua lista, com outro cadastro.`,
  };
  return { codigo: erro.codigo, mensagem: porNome[erro.codigo] ?? erro.message };
}
