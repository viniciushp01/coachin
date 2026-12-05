import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { buscarPorNome } from "@/lib/listas";
import { BackButton, EmptyState, SearchField, StudentRow, Tela } from "@/ui";
import { CHIP_DO_ALUNO, resumoDaLista, type LinhaDoAluno } from "./listaDeAlunos";

/**
 * Alunos que o professor arquivou (regra 189; Figma "Professor · Alunos", seção 10, Lista · 8):
 * resumo, busca, uma linha por aluno com o chip "Arquivado" e "Arquivado em dd/mm". Tocar abre a
 * tela do aluno arquivado, com "Reativar aluno". Sem barra fixa: cadastrar fica na Lista.
 */
export function ArquivadosPage({ linhas }: { linhas: LinhaDoAluno[] }) {
  const navegar = useNavigate();
  const [busca, setBusca] = useState("");
  const encontrados = buscarPorNome(linhas, busca);

  return (
    <Tela>
      <BackButton onClick={() => void navegar({ to: "/professor" })} />
      <div className="flex flex-col gap-16">
        <h1 className="text-title-screen">Arquivados</h1>
        {linhas.length > 0 && (
          <p className="text-body text-text-secondary">{resumoDaLista(linhas, busca)}</p>
        )}
      </div>
      {linhas.length === 0 ? (
        <EmptyState
          icone="person"
          titulo="Nenhum aluno arquivado"
          className="flex-1 justify-center"
        >
          Quem for arquivado aparece aqui e pode ser reativado.
        </EmptyState>
      ) : (
        <>
          <SearchField
            rotulo="Buscar aluno"
            placeholder="Buscar aluno"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          {encontrados.length === 0 ? (
            <EmptyState
              icone="search"
              titulo="Nenhum aluno encontrado"
              className="flex-1 justify-center"
            >
              Confira o nome ou busque só por parte do nome.
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-8">
              {encontrados.map((l) => (
                <li key={l.id}>
                  <StudentRow
                    nome={l.nome}
                    status={CHIP_DO_ALUNO[l.status]}
                    detalhe={l.detalhe}
                    onClick={() =>
                      void navegar({
                        to: "/professor/alunos/$alunoId",
                        params: { alunoId: l.id },
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Tela>
  );
}
