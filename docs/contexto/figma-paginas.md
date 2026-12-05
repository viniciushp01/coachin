# Coach In · Mapa de páginas do Figma

Atualizado em 27/10/2026. **Este arquivo manda sobre os nomes de página citados em `design.md`, `handoff-design-system.md` e `prompts-lotes-3-e-4.md`**, que usam os nomes antigos (reorganização feita depois deles). O `contexto-produto.md` já usa os nomes novos.

Arquivo: Coach In (`IDP8M2IKanbn60dyqmzjh1`).

## Convenções
- Páginas com ícone (`🎨 FUNDAÇÃO`, `📌 PRODUTO`, `🧭 VISÃO GERAL`, `👤 ALUNO`, `🎓 PROFESSOR`, `🛠️ ADMIN`, `🔗 COMPARTILHADO`, `🗄️ ARQUIVO`) são **separadores vazios**. Não colocar conteúdo nelas.
- Prefixo `Aluno ·` / `Professor ·` / `Admin ·` = telas daquele papel.
- **`↳` = página subordinada** (derivada da página de cima): páginas de fluxo (setas e toques numerados), o FigJam do produto e o backup do fluxo. Fica logo abaixo das telas que explica.
- Backups e versões antigas ficam só no grupo ARQUIVO.
- Página nova: criar no grupo certo, com o mesmo padrão de nome.

## Ordem atual
| Grupo | Página | Nome antigo |
|---|---|---|
| 🎨 FUNDAÇÃO | Brand | Brand |
| | Manual de marca | Manual de marca |
| | Refs | Refs |
| | Style guide | Style guide |
| | Componentes | Componentes (Molecules: **TodayCardFeito**, regra 163) |
| 📌 PRODUTO | ↳ FigJam | FigJam (agora com as decisões das rodadas 19 a 23) |
| 🧭 VISÃO GERAL | Todas as telas | (nova) cópia de todas as telas em seções (a 23ª rodada está no fim da página) |
| | Fluxo completo | (nova) quadro da jornada de ponta a ponta, com os casos de borda E1 a E29 e a raia "Aluno · Sem conexão" no fim |
| 👤 ALUNO | Aluno · Entrada | Entrada do aluno (seções 1 a 7, **8 · Casos de borda**, **9 · Conta aberta e sem convite**, **12 · Confirmação de e-mail e limites (28ª rodada; frame "E-mail · 8 Confirmar e-mail (botão)", regra 176)**, **13 · Convites: casos sem regra (29ª rodada)**) |
| | ↳ Fluxo · Aluno · Entrada | Fluxo · Entrada do aluno (com as trilhas F a J no fim) |
| | Aluno · Home | Home do aluno (seção "Home do aluno · estados": **Home · 6 Treino de hoje feito**, regras 163 e 174 (seção "Próximo treino"); em 12/11/2026 o botão "Solicitar novo treino" saiu de Home · 1, 2 e 6, regra 168, e Home · 9 ganhou a nota da regra 168; **Home · 9 e o botão da Home · 1 e 4 estão descartados pela regra 169**) |
| | Aluno · Ficha e painel do dia | Ficha e painel do dia (seção 1 · Ficha: **Ficha · 7 Próxima ficha (já treinou hoje)**, regra 163; seção 3 · Sem internet, 23ª rodada) |
| | ↳ Fluxo · Aluno · Painel do dia | Fluxo · Painel do dia |
| | Aluno · Abas | Abas do aluno (seções 1 a 4, mais a **2b · Progressão · gráfico (sugestão)**, regra 175: valem as telas 4 a 8, 10, 11 e 12; a **tela 9 (recorte de 12 registros, opção A) foi descartada** e "Perfil · 5" não existe; e a **3b · Histórico · detalhe do treino passado**, regra 188: Histórico · 3 Lista (toque abre o treino), 4 Treino (fichas) e 5 Ficha do treino (só leitura). Estado: telas 1 a 4 e 2b implementadas no app na fatia 6 (#163), com os textos do Figma; 3b no #178) |
| | Aluno · Avaliações | Avaliações físicas do aluno (regras 178 a 186, #169): `219:3076` 1 Lista e envio; `220:3484` 2 Leitura e revisão; `220:5566` 3 Resultado e comparativo; `220:6104` 4 Entrada e digitação (atalho "Minhas avaliações" no Perfil); `220:7327` 5 Avisos de envio. Estado: banco pronto (fatia 1, #170); telas na fatia 3 (#172) |
| 🎓 PROFESSOR | Professor · Entrada | (nova) ativar acesso, acesso ativado, link inválido, já tem conta, ativar acesso de professor?, acesso bloqueado |
| | ↳ Fluxo · Professor · Entrada | (nova) |
| | Professor · Alunos | Professor · Alunos (**seção 7: sair do app, regra 147; seção 8: convite com treino, regra 153; seção 9: aluno sem convite, regra 164, telas "Cadastrar · 3" e "Convite do aluno · 8 e 9"; seção 10: arquivar e excluir aluno, regra 189, telas "Lista · 7 Com atalho Arquivados", "Lista · 8 Arquivados", "Aluno · Arquivado · Reativar", "Aluno · Ativo · Arquivar (folha)", "Aluno · Convite pendente · Excluir sem treino (folha)" e "· Excluir com treino criado (folha)"; a folha de opção do "⋯" não está desenhada**) |
| | ↳ Fluxo · Professor · Alunos | Fluxo · Professor · Alunos |
| | Professor · Acompanhar | Professor · Acompanhar (seções 1 a 4, mais a **5 · Histórico · detalhe do treino passado**, regra 188: Histórico · 2 Lista (toque abre o treino), 3 Treino (fichas) e 4 Ficha do treino (só leitura); implementada no #178) |
| | ↳ Fluxo · Professor · Acompanhar | Fluxo · Professor · Acompanhar |
| | Professor · Avaliações | Avaliações físicas vistas pelo professor, só leitura (regras 181 a 183 e 186, #169): `220:6846` 1 Acesso, lista e estado vazio (atalho "Avaliações físicas" na tela do aluno); `220:6850` 2 Resultado e comparativo. Estado: telas na fatia 3 (#172) |
| | Professor · Treino | Professor · Treino (seções 5 e 6, 22ª e 23ª rodadas; **seção 8: fatia 4, regras 149 a 153, e agendar novo treino a qualquer momento, regra 187, telas "Agendar novo treino · 1 Dados (início sugerido)", "· 2 Confirmar troca antes do fim" e "· 3 Confirmar troca hoje" (222:5709, 222:5758 e 222:5828); seção 9: criar exercício, regra 157; seção 10: montagem rápida de repetições e descanso, regra 159, telas "Editar exercício · A1 a A5"; seção 12: criar treino para aluno sem convite, regra 164, telas "Criar treino · 18b e 7d"; seção 13: nome do exercício sem corte, regra 165, opção A "Editar ficha · A" e "Biblioteca · A", as demais telas são só comparação**) |
| | ↳ Fluxo · Professor · Treino | Fluxo · Professor · Treino |
| 🛠️ ADMIN | Admin · Professores | (nova) lista de professores, convidar, convites, bloquear; **4 · Lista: vazia, busca, nome vazio e sair** (29ª rodada, regra 145) |
| | ↳ Fluxo · Admin · Professores | (nova) |
| 🔗 COMPARTILHADO | ↳ Fluxo · Conta e privacidade | Fluxo · Conta e privacidade |
| 🗄️ ARQUIVO | [Backup] Aluno · Home | [Backup] Home do aluno |
| | [Backup] Aluno · Ficha e painel do dia | [Backup] Ficha e painel do dia |
| | ↳ [Backup] Fluxo · Aluno · Painel do dia | [Backup] Fluxo · Painel do dia |
| | [Backup] Aluno · Abas | [Backup] Abas do aluno |
| | Arquivo (versões antigas) | Arquivo (versões antigas) |


## Telas de solicitação de novo treino: descartadas (regra 169, 12/11/2026)
A solicitação foi retirada do app. O Vinicius arquiva estas telas no Figma; o código não as implementa:
- **Aluno · Entrada**, seção "7 · Solicitar novo treino" (Solicitação · 1 a 6) e a trilha D e E do fluxo.
- **Aluno · Ficha e painel do dia**, seção "3 · Sem internet": Home · 9 Solicitar treino sem conexão.
- **Aluno · Home**: o botão "Solicitar novo treino" das Home · 1 e 4 (e o estado "Solicitação enviada").
- **Professor · Acompanhar**, seção "1 · Tela do aluno": Aluno · 2 Com solicitação e Aluno · 4 Pedido cancelado.
- **Professor · Treino**: Criar treino · 15 Fichas · pedido cancelado e o chip "Pediu treino" da Lista · 1.
