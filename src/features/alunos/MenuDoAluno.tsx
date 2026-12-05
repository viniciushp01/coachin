import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { primeiroNome } from "@/lib/listas";
import { Button, IconButton, Sheet, useToast } from "@/ui";
import { arquivarAluno, erroComNome, excluirAluno, type AcaoDoMenu } from "./arquivarExcluir";

type MenuDoAlunoProps = {
  alunoId: string;
  nome: string;
  acao: AcaoDoMenu;
  /** Já existe treino (ativo ou agendado): a confirmação de excluir avisa (regra 189). */
  comTreino?: boolean;
};

const ROTULO: Record<AcaoDoMenu, string> = {
  arquivar: "Arquivar aluno",
  excluir: "Excluir aluno",
};

/**
 * O "⋯" no topo da tela do aluno (regra 189). Abre uma folha com uma opção só ("Arquivar aluno"
 * para o ativo; "Excluir aluno" para quem ainda não aceitou o convite), que leva à confirmação
 * desenhada no Figma ("Professor · Alunos", seção 10). A folha de opção não está no Figma: segue
 * o padrão de folha do design.md (título, ação e "Cancelar" em contorno). Exige conexão (regra
 * 116): sem ela, o toast de erro e nada muda. Deu certo: volta à Lista com o toast de sucesso.
 */
export function MenuDoAluno({ alunoId, nome, acao, comTreino = false }: MenuDoAlunoProps) {
  const navegar = useNavigate();
  const roteador = useRouter();
  const mostrarToast = useToast();
  const [etapa, setEtapa] = useState<"fechado" | "opcao" | "confirmar">("fechado");
  const [ocupado, setOcupado] = useState(false);
  const quem = primeiroNome(nome);
  const fechar = () => setEtapa("fechado");

  async function confirmar() {
    setOcupado(true);
    try {
      await (acao === "arquivar" ? arquivarAluno(alunoId) : excluirAluno(alunoId));
    } catch (causa) {
      const erro = erroComNome(causa, nome);
      setOcupado(false);
      fechar();
      mostrarToast("error", erro.mensagem);
      // Aceitou o convite enquanto o professor confirmava: a tela vira a do aluno ativo,
      // que oferece arquivar.
      if (erro.codigo === "student_already_active") void roteador.invalidate();
      if (erro.codigo === "student_not_found") void navegar({ to: "/professor", replace: true });
      return;
    }
    mostrarToast("success", acao === "arquivar" ? "Aluno arquivado." : "Aluno excluído.");
    await navegar({ to: "/professor", replace: true });
  }

  const confirmacao =
    acao === "arquivar"
      ? {
          titulo: `Arquivar ${quem}?`,
          texto: `${quem} deixa de ver o treino e sai da sua lista. O treino e as marcações ficam guardados. Para voltar, use Arquivados.`,
          acoes: (
            <>
              <Button disabled={ocupado} onClick={() => void confirmar()}>
                Arquivar aluno
              </Button>
              <Button variante="secondary" onClick={fechar}>
                Cancelar
              </Button>
            </>
          ),
        }
      : {
          titulo: comTreino ? `Excluir ${quem} mesmo com treino?` : `Excluir ${quem}?`,
          texto: comTreino
            ? `Já existe um treino criado para ${quem}, que ainda não aceitou o convite. Ao excluir, o cadastro, o treino e o convite serão apagados. Não dá para desfazer.`
            : `${quem} ainda não aceitou o convite. O cadastro e o convite serão apagados, e o link deixa de valer. Não dá para desfazer.`,
          // Como a regra 120: manter é o principal; excluir em contorno, sem vermelho.
          acoes: (
            <>
              <Button onClick={fechar}>Manter aluno</Button>
              <Button variante="secondary" disabled={ocupado} onClick={() => void confirmar()}>
                Excluir aluno
              </Button>
            </>
          ),
        };

  return (
    <>
      <IconButton icone="more_horiz" rotulo="Mais opções" onClick={() => setEtapa("opcao")} />
      <Sheet
        aberta={etapa === "opcao"}
        aoFechar={fechar}
        titulo={nome}
        acoes={
          <>
            <Button variante="secondary" onClick={() => setEtapa("confirmar")}>
              {ROTULO[acao]}
            </Button>
            <Button variante="secondary" onClick={fechar}>
              Cancelar
            </Button>
          </>
        }
      />
      <Sheet
        aberta={etapa === "confirmar"}
        aoFechar={fechar}
        titulo={confirmacao.titulo}
        acoes={confirmacao.acoes}
      >
        {confirmacao.texto}
      </Sheet>
    </>
  );
}
