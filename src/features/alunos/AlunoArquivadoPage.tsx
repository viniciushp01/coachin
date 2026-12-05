import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { primeiroNome } from "@/lib/listas";
import { BackButton, BarraFixa, Button, Chip, Notice, Tela, useToast } from "@/ui";
import type { AlunoArquivado } from "./alunoVinculado";
import { erroComNome, reativarAluno } from "./arquivarExcluir";
import { dataCurta } from "./conviteDoAluno";
import { CHIP_DO_ALUNO } from "./listaDeAlunos";

/**
 * Aluno arquivado, na visão do professor (regra 189; Figma "Professor · Alunos", seção 10,
 * "Aluno · Arquivado · Reativar"): nome, chip "Arquivado", e-mail, o aviso "Arquivado em dd/mm" e
 * o botão laranja "Reativar aluno". Sem "⋯": arquivado não se exclui. Reativar exige conexão
 * (regra 116); com outro professor ativo, o toast de erro e nada muda. Deu certo: a tela vira a do
 * aluno ativo, com o treino e as marcações como estavam.
 */
export function AlunoArquivadoPage({ aluno }: { aluno: AlunoArquivado }) {
  const navegar = useNavigate();
  const roteador = useRouter();
  const mostrarToast = useToast();
  const [ocupado, setOcupado] = useState(false);
  const quem = primeiroNome(aluno.nome);
  const chip = CHIP_DO_ALUNO.arquivado;

  async function reativar() {
    setOcupado(true);
    try {
      await reativarAluno(aluno.id);
    } catch (causa) {
      const erro = erroComNome(causa, aluno.nome);
      setOcupado(false);
      mostrarToast("error", erro.mensagem);
      if (erro.codigo === "student_not_found") {
        void navegar({ to: "/professor/arquivados", replace: true });
      }
      return;
    }
    mostrarToast("success", "Aluno reativado.");
    await roteador.invalidate();
  }

  return (
    <Tela barra="um">
      <BackButton onClick={() => void navegar({ to: "/professor/arquivados" })} />
      <div className="flex flex-col items-start gap-8">
        <h1 className="w-full truncate text-title-screen">{aluno.nome}</h1>
        <Chip tom={chip.tom}>{chip.texto}</Chip>
      </div>
      <p className="text-body text-text-secondary">{aluno.email ?? "Sem e-mail no cadastro"}</p>
      <Notice
        tom="neutral"
        titulo={aluno.arquivadoEm ? `Arquivado em ${dataCurta(aluno.arquivadoEm)}` : "Arquivado"}
      >
        Sem acesso ao treino. O treino e as marcações ficam guardados. Ao reativar, {quem} volta a
        ver o treino.
      </Notice>
      <BarraFixa>
        <Button disabled={ocupado} onClick={() => void reativar()}>
          Reativar aluno
        </Button>
      </BarraFixa>
    </Tela>
  );
}
