# Coach In · Workflow de desenvolvimento

Como produto, design e código andam juntos. Leia este arquivo antes de planejar trabalho novo. Ele não repete regras de negócio (vivem em `docs/contexto/contexto-produto.md`) nem o desenho do banco (`docs/schema-coach-in.md`).

Última verificação do estado: 06/11/2026.

## 1. Princípios

1. **O repositório é a fonte da verdade.** Desde 05/11/2026, o Project do claude.ai não é mais espelhado (seção 8).
2. **Documento, não conversa.** Cada agente começa do zero e só sabe o que está em arquivo. Decisão que não foi escrita não existe.
3. **Ninguém inventa regra de negócio.** Dúvida de negócio vira pergunta; decisão vira regra numerada em `contexto-produto.md`. Textos e estados pequenos não viram regra (seção 7).
4. **Só o Claude Code aplica migrations.** Os chats de produto desenham, revisam e testam, mas não aplicam. Migration aplicada nunca se edita: cria-se uma nova.
5. **Tela e banco da mesma fatia andam juntos.** Nada de tabela sem tela que a use, nem tela sem teste de acesso (RLS) por trás.
6. **Um único dono para o que é compartilhado** (componentes base, migrations, numeração de regras). Isso evita cinco botões diferentes e dois `0007`.

## 2. Quem faz o quê

| Quem | Faz | Não faz |
|---|---|---|
| **Você** | Decide produto, aprova entregas, conversa com o jurídico | Aplicar migration à mão |
| **Claude no app (chats)** | Decide e registra regras, desenha no Figma, escreve e revisa schema, responde dúvidas de produto | Aplicar migration; editar código do app |
| **Claude Code (repositório)** | Código do app, migrations, testes, tipos, PRs, deploy | Inventar regra; mudar design sem registrar |

Os dois lados conversam por **arquivos**: pendências voltam para `contexto-produto.md` (seção "Pontos em aberto") e para issues.

## 3. Estado atual (12/11/2026)

- **Produto:** regras numeradas em `contexto-produto.md` (a solicitação de novo treino foi retirada, regra 169; o número vivo está no `ESTADO.md`). Nenhum ponto bloqueando o piloto. Pendências menores na seção 8 do `contexto-produto.md`.
- **Banco:** migrations 0001 a 0020 aplicadas (a 0020, arquivar e excluir aluno, #179, via MCP em 05/12/2026, registrada como `20261205142751`; a 0019, avaliações físicas, #170, pelo SQL Editor em 30/11/2026; antes dela, a 0018 `20261123131955_my_pending_student_invite`; a 0017, `20261112180000_backfill_workout_seen`, está registrada no Supabase como `20261113121930`) no Supabase (`kfjjiajxgbsqpuskxbzb`) e iguais às do repositório (a 0007, a 0012 e a 0019 entraram pelo SQL Editor; ver `docs/schema-coach-in.md`). 619 verificações passando (PGlite). Administrador criado. Edge Functions `ativar-professor` e `enviar-convite` publicadas (pasta `supabase/functions`, testes em Deno no CI).
- **Design:** Figma completo até a 24ª rodada. Faltam no FigJam original as seções 19 a 24.
- **App:** **Fase 0 concluída** em 28/10/2026 (PR #1). Produção em https://coachin.vercel.app. Stack: `docs/adr/0001-stack.md` (Vite + React + TypeScript, SPA na Vercel). Tokens em `src/styles/tokens.css`; componentes base em `src/ui` (catálogo em `/dev/componentes`); camada Supabase em `src/lib` (`supabase.ts`, `rpc.ts`, `erros.ts`); roteamento por papel (`src/lib/destino.ts` e `sessao.ts`, rotas `/entrar`, `/admin`, `/professor`, `/aluno`, `/sem-professor`, `/primeiro-acesso`, `/bloqueado`); CI em `.github/workflows/ci.yml`. `main` protegida (PR obrigatório e os dois jobs do CI verdes). Projeto `coachin` na Vercel com preview por PR.
- **Fatia 1 (Acesso) concluída** em 28/10/2026 (spec #8, PRs #23 a #32): login completo, criar conta e "Confirme seu e-mail", login com e-mail não confirmado, volta do link de confirmação, "Esqueci a senha" por link de 1 dia (vencido e já usado separados pela hora do pedido no link), sessão de 30 dias sem uso controlada no app (`src/lib/inatividade.ts`), "Sair" só deste aparelho e a folha "Sair do app?" pronta para o Perfil (fatia 6). Formulários com react-hook-form + zod (`src/lib/formularios.ts`). Rotas novas: `/criar-conta`, `/confirme-seu-email`, `/confirmar-email`, `/esqueci-a-senha`, `/confira-seu-email`, `/nova-senha`. As áreas dos papéis continuam provisórias ("Olá") até as fatias seguintes. Sem migration nova.
- **Fatia 2 (Convites e vínculo) concluída** em 30/10/2026 (spec #39, PRs #55 a #72): convite de aluno (abrir o link e voltar a ele depois do login, vincular, trocar de professor, recusar), primeiro acesso com aviso de dados e perfil em 2 passos, cadastro de aluno e "Convite gerado", aluno com convite pendente, expirado e recusado, lista de professores e "Convidar professor" do administrador com os estados do convite, convite de professor com conta, sem conta ("Ative seu acesso", Edge Function `ativar-professor`) e de outra conta, os casos da regra 137 e o envio do convite por e-mail com intervalo de 60 s (Edge Function `enviar-convite`). Migrations 0008 e 0009. Regras 132 a 145 (29ª rodada). A área do professor ainda é provisória (lista de alunos com convite) até a fatia 3, e a do aluno até a 5.
- **Fatia 3 (Professor: lista de alunos) concluída** em 03/11/2026 (spec #74, PRs #81, #83 e #84): `/professor` deixa de ser provisória e vira a Lista de alunos (resumo, busca sem acento e sem maiúsculas, lista vazia, "Sair" sem a fila local), com os convites (detalhe com as datas, abre a tela do aluno com convite) e os alunos vinculados (chip de status, detalhe "treinou hoje"/último treino com a ficha, chip "Pediu treino"). Migration 0010 (`last_done_letter` na view `teacher_student_list`). Regras 146 e 147. À parte, o #80 (PR #82) fechou os dois casos do convite que ficaram do #49. A tela do aluno vinculado chega com as fatias 4 e 7; a área do aluno continua provisória até a 5.
- **Fatia 7a (Professor acompanha o aluno, só leitura) concluída** em 12/11/2026 (#141): os quatro atalhos da tela do aluno (só Perfil e Histórico sem treino ativo, como no Figma), Calendário mensal com painel do dia e ficha em modo leitura, Progressão de carga (lista e detalhe com histórico), Histórico de treinos e Perfil com "Abrir WhatsApp". Sem migration (a RLS do professor já cobria as leituras). Componente novo `MonthDay`. A 7b (solicitação de novo treino) continua pendente.
- **Fatia 7b (Solicitação de novo treino) feita** em 12/11/2026 (#143, PR #144 mergeado e migration 0016 aplicada): o aluno pede um novo treino na home e na tela sem treino, cancela enquanto o professor não agiu (folha de confirmação, toast) e vê a folha "Sem conexão" sem internet; o professor vê o chip e o aviso do pedido na tela do aluno, o aviso de pedido cancelado (regra 166) e, se o pedido for cancelado durante a montagem, o aviso no topo das fichas com o link do WhatsApp. Migration 0016 (`my_request_status`). A regra 35 foi substituída pela 167, e a regra 168 limita o botão da home à última semana e ao depois do fim.
- **Fatia 7b retirada** em 12/11/2026 (#149, regra 169): por decisão do dono do produto, a solicitação de novo treino saiu do app (aluno e professor), sem mudança no banco, que fica dormente. O aluno que quer um treino novo fala com o professor fora do app.
- **Pop-up "Seu treino novo chegou" feito** em 12/11/2026 (#151, regra 170; item adiado da fatia 5): a home do aluno avisa do treino ativo novo ao abrir o app e ao voltar a ele, uma vez por treino, em silêncio sem conexão. Migration 0017 (backfill do `workout_seen` para quem já usava o app, sem mudar funções), aplicada em 13/11/2026.
- **Setas de semana na home do aluno feitas** em 17/11/2026 (regra 171), fora da ordem do plano: o aluno volta às semanas anteriores (e avança até a semana de hoje ou a da data de fim) para marcar ou alterar um dia que esqueceu. Só app, sem mudança de banco.
- **Convite sobrevive à confirmação em outro navegador feito** em 22/11/2026 (#155, regra 172): o token vai em `?convite=` no link de confirmação e o Login o guarda de novo; `/sem-professor` orienta a abrir o link do convite de novo. Só app, sem mudança de banco.
- **Convite pendente do e-mail da conta feito** em 23/11/2026 (#157, regra 173): aluno sem professor e com e-mail confirmado vê "Vincular ao professor?" em `/sem-professor` mesmo sem o link, e aceita ou recusa pelo id do convite. Migration 0018 (três funções novas; `accept_student_invite` com a parte comum extraída, sem mudar o comportamento).
- **Home: "Próximo treino" em seção própria feito** em 23/11/2026 (#159, regra 174): depois de treinar no dia, a home mostra o card Feita hoje, a seção "Próximo treino" (FichaTile com seta, abre a ficha) e "Outras fichas". Figma atualizado (TodayCardFeito e Home · 6)..
- **Fatia 6 (Aluno: abas) feita** em 26/11/2026 (#163, regra 175): menu inferior com as 5 abas (Início, Frequência, Progressão, Histórico, Perfil) e as telas `/aluno/frequencia` (mês com "N treinos em <mês>" e painel do dia editável), `/aluno/progressao` e `/aluno/progressao/$exercicioId` (detalhe com selo de variação, gráfico de evolução em SVG próprio e filtro de período, só no aluno), `/aluno/historico`, `/aluno/perfil` e `/aluno/perfil/editar` (editar dados, "Sair", "Excluir minha conta" com `delete_my_account`). As abas reaproveitam as leituras do professor (`features/acompanhar/dados.ts`, funções `...De(aluno)`) com o aluno logado como fonte. O "Sair" saiu do topo do Início e mora no Perfil. Sem migration (RLS do aluno já cobria as leituras; conferido nas políticas). Figma: `figma-paginas.md`.
- **Link de confirmação só confirma ao toque feito** em 26/11/2026 (#165, regra 176): `/confirmar-email` com `token_hash` mostra "Confirmar e-mail" e só chama `verifyOtp` ao toque, então o verificador de links do e-mail não gasta mais o link. Links antigos seguem pelo fluxo da regra 128. Só app e o modelo "Confirm signup" no painel do Supabase (`docs/email-templates-pt-br.md`), sem migration.
- **Avaliações físicas (bioimpedância), telas feitas sem IA** (#169, fatias #170 a #172; regras 178 a 186): fatia 1 (regras, banco, RLS e funções, migration 0019 aplicada em 30/11/2026), fatia 2 (Edge Function `extrair-bioimpedancia`, #171, PR #175: fica no repositório, **sem deploy e sem secret**) e fatia 3 (#172: telas do aluno em Perfil > "Minhas avaliações", com lista, resultado, comparativo e **digitar os valores**, e do professor em Acompanhar > aluno > "Avaliações físicas", só leitura). **Decisão de 30/11/2026: sem gasto com IA por enquanto**, então o app não envia PDF ou foto, não tem a tela de revisão do rascunho e não chama `reservar_leitura_avaliacao`, `criar_rascunho_avaliacao` nem a função; o aluno digita e o exame entra confirmado (`criar_avaliacao_manual`). A chave `LEITURA_POR_IA` (`src/lib/avaliacoes.ts`, hoje `false`) só troca os textos; ligar a IA no futuro pede as telas de envio, leitura e revisão (Figma "Aluno · Avaliações", seções 2 e 5), o secret `ANTHROPIC_API_KEY`, testar o Haiku 5.5, rodar `ia_test.ts` e o deploy da função.
- **Arquivar e excluir aluno feito** em 05/12/2026 (#179, regra 189): "⋯" na tela do aluno (ativo arquiva; quem não aceitou o convite é excluído, com aviso quando já há treino), atalho "Arquivados (N)" na Lista, tela `/professor/arquivados` e tela do aluno arquivado com "Reativar aluno". Migration 0020 (`archive_student`, `unarchive_student`, `delete_student`, motivo `archived_by_teacher`, RLS e view).
- **App se atualiza sozinho feito** em 26/11/2026 (regra 177): a versão nova, procurada ao abrir o app, entra sozinha e sem aviso, menos com o aluno na ficha (espera ele sair). Antes, ela só entrava depois de fechar todas as abas. `src/lib/atualizacaoDoApp.ts` e `src/main.tsx`; só app.
- **Histórico detalhado do treino passado feito** em 05/12/2026 (#178, regra 188): aluno (aba Histórico) e professor (Histórico de treinos) tocam no treino passado, veem as fichas ("Feita N vezes") e abrem cada uma em leitura, com a carga ao fim do treino (última edição até a véspera do início do seguinte, no fuso do aluno) e o chip "Hoje: X kg" quando difere. Ficha só leitura da regra 69 e a nova compartilham `ExercicioEmLeitura`. Sem mudança de banco (a RLS de `load_history` já cobre o professor).

## 4. Fases

### Plano até o piloto (decidido em 05/11/2026)

**Objetivo:** um professor real monta o treino, e 2 ou 3 alunos reais fazem esse treino pelo app durante 2 semanas. O resto se decide com base nesse uso. Vale sobre a ordem da tabela da Fase 1.

| Etapa | O que entra |
|---|---|
| 1. ~~Fechar a fatia 4~~ | Concluída em 05/11/2026: criar e editar treino, arrastar, biblioteca (buscar, criar, ocultar) |
| 2. ~~Fatia 5 reduzida~~ | Concluída em 05/11/2026 (#115): Início com semana e "Ficha de hoje", ficha com exercícios e descanso, marcar como feito, desfazer, marcar dia passado, registrar carga. Menu só com o que existe, e um jeito de sair da conta |
| 3. ~~Fatia 8~~ | Concluída em 05/11/2026 (#117): PWA e fila offline (regras 38 e 116) |
| 4. Piloto | **Em andamento.** Teste de ponta a ponta dos três papéis, iPhone e Android com o app instalado, 2 semanas de uso |

Ao concluir uma etapa, risque o nome dela na tabela (~~assim~~): o ESTADO.md usa a primeira etapa sem risco como a etapa atual.

**Adiados até o piloto responder:**

- **Fatia 10** (a 7a, acompanhar o aluno em só leitura, e a 7b, solicitação de novo treino, foi feita antes do piloto e retirada em seguida, #141, #143 e #149) e, na fatia 5, o aviso de treinar além da frequência e a sugestão de descanso. O pop-up de treino novo foi feito antes do piloto (#151, regra 170).

**Não será explorado enquanto não houver demanda real** (reavaliar se surgir reclamação): a **solicitação de novo treino** pelo app (regra 169). O banco segue dormente (`docs/schema-coach-in.md`).

**Antes de abrir para o público, continuam obrigatórios:** a fatia 9 e a Fase 2. No piloto, combinar o uso dos dados com os participantes e atender à exclusão de conta manualmente, se alguém pedir.

### Fase 0 · Fundação (sequencial, um agente só)

Entra tudo o que as fatias vão compartilhar. Só depois disso se paraleliza.

1. ~~**Decidir a stack**~~ Feito: `docs/adr/0001-stack.md`.
2. ~~**Tokens do `design.md`**~~ Feito: `src/styles/tokens.css`.
3. ~~**Componentes base**~~ Feito: `src/ui`, catálogo em `/dev/componentes`.
4. ~~**Camada Supabase**~~ Feito: `src/lib/supabase.ts`, `rpc.ts`, `erros.ts`.
5. ~~**Roteamento por papel**~~ Feito: `src/lib/destino.ts` e `sessao.ts`, guardas em `src/routes`.
6. ~~**Pipeline**~~ Feito: CI (`.github/workflows/ci.yml`: formato, lint, tipos, Vitest, build e testes do banco). `main` protegida e preview da Vercel em cada PR (projeto `coachin`).

Pronto quando: um "olá" autenticado roda no preview, os componentes base têm exemplos e o CI está verde.

### Fase 1 · Fatias verticais (paralelizáveis depois da Fase 0)

Cada fatia = telas + funções do banco que ela usa + testes. Ordem sugerida pelas dependências:

| # | Fatia | Depende de | Regras principais |
|---|---|---|---|
| 1 | ~~Acesso: criar conta, confirmar e-mail, login, esqueci a senha, sessão, sair~~ Concluída (#8) | Fase 0 | 39, 47 a 51, 78, 83, 88 a 90, 100, 121, 127 a 131 |
| 2 | ~~Convites e vínculo: administrador → professor; professor → aluno; primeiro acesso~~ Concluída (#39) | 1 | 46 a 49, 57, 58, 79, 82, 91 a 98, 102, 132 a 145 |
| 3 | ~~Professor: lista de alunos (o cadastro entrou na fatia 2)~~ Concluída (#74) | 2 | 54 a 59, 109, 147 |
| 4 | ~~Professor: montar e editar treino, biblioteca~~ Concluída para o piloto (#86; #94, #98 e #97 feitos para o piloto, o #97 em 02/12/2026 com a regra 187; 0011 aplicada, #95 fechado) | 3 | 73 a 77, 104 a 107, 111, 118, 122, 187 |
| 5 | ~~Aluno: início, ficha, marcar como feito, carga~~ Concluída (#115, versão reduzida do plano do piloto) | 4 | 1 a 29, 43, 110, 117 |
| 6 | ~~Aluno: Frequência, Progressão, Histórico, Perfil~~ Concluída (#163; excluir conta entra aqui, fatia 9 fica com bloquear professor e tela de aluno bloqueado) | 5 | 44, 45, 85, 99, 120, 121, 175 |
| 7 | Professor acompanha, solicitação de novo treino. **7a ~~calendário, progressão, histórico e perfil, só leitura~~ concluída (#141)**; **7b ~~solicitação de novo treino (40, 52, 62, 70, 103)~~ feita (#143) e depois retirada (#149, regra 169)** | 5 | 40, 52, 61 a 72, 103 |
| 8 | ~~PWA e fila offline~~ Concluída (#117) | 5 | 38, 116 |
| 9 | Conta: excluir, bloquear professor, tela de aluno bloqueado | 2 | 94, 95, 119, 120 |
| 10 | Cardio na ficha: colunas em `workout_days`, seção na edição da ficha e cartão na ficha do aluno | 4 e 5 | 126 |

A 8 só começa depois que a 5 estiver estável.

### Fase 2 · Antes do lançamento

- Jurídico: prazo e retenção da exclusão de conta (regra 120), dados de menores (84), telefone (108).
- Security e Performance Advisor do Supabase sem alertas novos (hoje: só índices ainda não usados, esperado em banco vazio, e políticas permissivas múltiplas, aceitas pelo desenho).
- Teste de ponta a ponta dos três papéis; teste em iOS e Android instalado na tela inicial.
- Confirmar as premissas abertas: e-mail reutilizável após excluir conta (E28), sessão de 30 dias.

## 5. Ciclo de cada fatia

Para cada etapa, em uma sessão só:

1. **Spec curta.** Uma issue por etapa, citando as regras pelo número. Sem quebrar em vários tickets nem escrever o texto exato de cada tela: a sessão usa as telas que existem no Figma e propõe o que faltar.
2. **Implementar com testes primeiro** (`/tdd`). Banco: teste de RLS e de função antes da migration.
3. **Mudou o banco?** Nova migration → `node supabase/tests/pglite/run.mjs` → aplicar via MCP → `generate_typescript_types` → Security Advisor → atualizar `docs/schema-coach-in.md`.
4. **Revisar.** `/code-review` completo só em banco, autenticação e permissões, com revisor separado. Nos demais casos, testes e CI bastam.
5. **PR.** `/pr`. Merge automático com CI verde, sem esperar aprovação, **exceto em banco, autenticação e permissões**, que aguardam o ok do Vinicius. (05/11/2026: o Vinicius autorizou a sessão principal a mergear sozinha nesses casos, sem pedir a cada PR.)
6. **Fechar a etapa.** Um preview do Vinicius, no celular, com a lista de textos e estados propostos para revisar.

Modelo: Sonnet como padrão; Opus só em migration, autenticação e permissões. A sessão lê só as regras da etapa, não o `contexto-produto.md` inteiro.

Problema durante o caminho: `/diagnosing-bugs`. Contexto grande demais para uma sessão: `/handoff`.

## 6. Trabalho em paralelo

- **Sem paralelo e sem sessão coordenadora:** uma etapa de cada vez, em worktree próprio. Ninguém trabalha na `main` direto.
- **Migrations:** uma por vez, com o número conferido antes de começar. Quem aplica roda os testes inteiros depois.
- **Componentes base:** a sessão da etapa cria o que precisar em `src/ui`, seguindo o `design.md`.
- **Numeração de regras:** a próxima está no `ESTADO.md` ("Próxima regra"), calculada a partir do `contexto-produto.md`. Não escreva o número aqui: ele envelhece a cada regra.

## 7. Quando uma regra de negócio muda ou aparece

1. **Regra de negócio:** quem encontrou a dúvida pergunta ao Vinicius (issue `needs-info` ou na própria sessão), sem decidir sozinho. A decisão vira regra numerada em `contexto-produto.md`, com data.
2. **Texto ou estado pequeno:** a sessão propõe, anota na lista da etapa e segue. Só vira regra se mudar o comportamento do negócio.
3. **Efeitos:** ajustar o que a decisão atingir (`design.md`, `docs/schema-coach-in.md` e migration nova, código).

## 8. Sincronizar os documentos

- **Edição:** sempre no repositório (`docs/contexto/`).
- **Project do claude.ai:** não é mais espelhado. O que estiver lá pode estar desatualizado; decisão tomada lá precisa entrar no repositório para valer. Os chats do Project leem, no começo de cada conversa, `ESTADO.md` e `INDICE-REGRAS.md` da branch `claude-estado` (gerados por `.github/workflows/estado.yml`; URL: https://raw.githubusercontent.com/viniciushp01/coachin/claude-estado/ESTADO.md). O texto das instruções do Project fica versionado em `docs/agents/instrucoes-do-project.md`.
- **Documentação sempre atualizada (regra permanente):** o repositório alimenta tudo (Project do claude.ai via `ESTADO.md`, pasta local por `git pull`). Todo PR que muda comportamento, regra, tela, banco, plano ou fluxo de trabalho atualiza, **no mesmo PR**, os documentos que ele atinge: `contexto-produto.md` (regra numerada), `design.md`, `schema-coach-in.md` (e a lista de migrations aplicadas no `CLAUDE.md`), a tabela e o resumo de fatias da seção 4 deste arquivo e as pendências da seção 10. Ao fechar a tarefa, confira se algum documento ficou dizendo o contrário do código. O `ESTADO.md` é gerado (não edite) e já avisa quando o WORKFLOW diverge. Mudou o texto das instruções do Project? Edite `docs/agents/instrucoes-do-project.md` e avise o Vinicius para colar de novo no claude.ai, o único texto que não se atualiza sozinho.
- **Figma:** referência visual, sem obrigação de desenhar cada caso raro. Mudança de texto decidida no código não exige atualização imediata.

## 9. Definição de pronto (qualquer ticket)

- [ ] Atende às regras citadas, sem regra nova inventada.
- [ ] Segue o `design.md` e as telas que existem no Figma (tokens, componentes, um botão laranja por tela, textos em pt-BR, tom acolhedor).
- [ ] Testes passando; mudança de banco com migration nova, testada e aplicada pelo Claude Code.
- [ ] Security Advisor sem alerta novo.
- [ ] Tipos do banco regerados, se o banco mudou.
- [ ] Docs atualizados **no mesmo PR** (`contexto-produto.md`, `design.md`, `schema-coach-in.md`, tabela de fatias e pendências do WORKFLOW, lista de migrations do `CLAUDE.md`, conforme o caso). Nada mudou nos docs? Diga no PR por quê (seção 8).
- [ ] CI verde. Preview no celular uma vez por etapa (seção 5).

## 10. Pendências conhecidas

- Sem caso real ainda: ocultar exercício do catálogo para todos (regra 148; `exercise_hidden` é por professor).
- Fatia 1: links de confirmação enviados antes do PR #31 voltam para `/entrar` e entram direto (só contas de teste); SMTP do Gmail a trocar por provedor transacional antes do lançamento (Fase 2).
- Figma: o frame "Login · 2 Erro de credenciais" diz "E-mail ou senha incorretos"; o texto decidido é "E-mail ou senha não conferem." (corrigir no Figma).
- Figma: página "↳ Fluxo · Conta e privacidade" com frames antigos sobrepostos; toques numerados e raia própria para os frames novos da 24ª rodada.
- Fatia 9 (excluir conta): apagar os rascunhos guardados no aparelho com `limparRascunhos(conta, () => false)` (regra 162).
- Regra 164 (#135), propostas: a linha da Lista do aluno sem convite diz "Convite ainda não enviado" (texto do aviso da tela dele); a mensagem de `invite_already_sent` é "O convite já foi enviado. Use Reenviar convite.". O Figma (Convite do aluno · 8 e 9) mostra "Corrigir e-mail" no aluno sem convite: ficou de fora, porque mudar o e-mail está fora da #135 e pede função nova; "Agendar novo treino" saiu no #97 (regra 187).
- Fatia 7b (#143), propostas: retiradas junto com a funcionalidade (#149, regra 169). Texto proposto no #149 para o treino concluído: "Você pode continuar treinando com as fichas atuais. Para um treino novo, fale com o seu professor." (sem botão, sem gênero e sem culpa).
- Supabase Auth, antes de abrir ao público (WARN do Security Advisor de 12/11/2026): validade do OTP maior que 1 hora (hoje 86400 s, por decisão) e proteção contra senhas vazadas desligada (decidido em 12/11/2026: não ligar por ora, basta a proteção básica do plano gratuito; o WARN fica aceito). Detalhe em `contexto-produto.md`, seção 8.
- Pop-up de treino novo (#151), proposta: o texto do Figma "O professor Carlos ativou “…”. Ele já está no seu Início." virou "[nome] ativou “[treino]”. O treino já está no seu Início." (regra 144: nome sem artigo de gênero; "Ele" podia parecer o professor). Sem nome do professor: "Seu professor ativou…". Corrigir no Figma.
- Convite pendente do e-mail da conta (#157), propostas a revisar: (a) convite mais recente de **professor bloqueado** (`teacher_unavailable`) mostra "Você ainda não tem um professor" como hoje, porque a tela da regra 133 não tem botão e prenderia o aluno; um convite mais antigo e válido fica escondido nesse caso, só pelo link; (b) convite que mudou com a tela aberta vira toast e o destino é lido de novo, sem as telas sem saída do link; (c) depois de "Agora não", se houver outro convite pendente, ele é oferecido na próxima abertura; (d) sem conexão, fica a tela de hoje.
- Fatia 6 (#163), propostas e limites: (a) o filtro do gráfico aparece quando o **primeiro e o último registro** distam mais de 30 dias (leitura de "registros em mais de 30 dias", regra 175); (b) "Editar dados" sem conexão mostra o aviso "Sem conexão: O que você digitou continua aqui. Salve de novo quando a conexão voltar." (texto proposto; regra 116 só descreve o comportamento); (c) "Termos de uso" e "Política de privacidade" ficam sem seta e sem toque até o jurídico; (d) sem conexão, Progressão, Histórico, Perfil e o detalhe do exercício caem na tela de erro de rota (a tela "Sem conexão" própria das abas está fora da fatia, e não há cópia local do histórico de cargas); a Frequência usa o treino guardado; (e) a fila local de uma conta excluída não é apagada; (f) o "Ver todos os N registros" expande a lista na própria tela.
- Avaliações físicas, fatia 3 (#172), propostas: (a) como o aluno só digita, o botão da lista se chama "Digitar exame" (volta a "Enviar exame" com `LEITURA_POR_IA`) e o estado vazio fala em digitar os valores; (b) "Mais medidas" abre os campos extras na própria tela (IMC, proteína, minerais, relação cintura-quadril, grau de obesidade, pontuação, peso ideal, controles do aparelho, massa magra e gordura por região), em vez de uma tela à parte; (c) a figura do corpo mostra os valores dentro de cada região (sem silhueta desenhada); (d) o professor vê "Nenhum exame ainda" no atalho do aluno quando não há exame confirmado; (e) sem conexão, "Digitar os valores" mostra o aviso "Sem conexão" e mantém o digitado (a fila offline fica fora, ponto em aberto 3 da regra 185); (f) a tela do aluno sem professor ativo lista os exames, mas salvar um novo dá "Você ainda não tem um professor." (regra 91).
- Regra 176 (#165): modelo "Confirm signup" trocado no painel do Supabase em 26/11/2026, depois do deploy (sem teste real de cadastro ainda). Propostas a revisar: (a) a tela "Confirmar e-mail" foi desenhada a partir do código, no padrão de "Este link expirou" (Figma: Aluno · Entrada, seção 12, "E-mail · 8 Confirmar e-mail (botão)"); (b) sem conexão ou muitas tentativas ao tocar, toast de erro e o botão continua (o token não foi gasto). O frame "E-mail · 2 Link já usado" já tem o texto novo. Um dia depois da troca do modelo, todos os links antigos venceram e o fluxo antigo de `resolverLinkDeConfirmacao` pode sair.
- Avaliações físicas (#170), propostas a revisar: (a) no rascunho, valor fora da faixa plausível, unidade estranha e peso que não bate com gordura + massa magra viram **alerta** no campo (Figma "Revisar com atenção"); ao confirmar ou digitar, valor impossível é **recusado** (`medida_invalida`, `medidas_inconsistentes`) e unidade estranha não corrigida também (`unidade_nao_conferida`); (b) faixas plausíveis por medida em `avaliacao_metricas` (ex.: peso 20 a 300 kg, % de gordura e de água 3 a 70); (c) o professor novo vê também os exames feitos com o professor antigo (o exame é da conta, como o perfil); (d) textos novos em `src/lib/erros.ts`; (e) LGPD antes do lançamento: regra 185.
- Avaliações físicas (#171), leitura por IA **adiada** (30/11/2026, decisão do Vinicius: sem custo por ora): a função está no repositório, **sem deploy e sem secret**; a fatia 3 deve funcionar só com digitação (a tela de enviar PDF ou foto fica escondida). Para ligar depois: criar `ANTHROPIC_API_KEY` (sugestão: teto de gasto baixo e testar Haiku 5.5, ponto em aberto 6 da regra 178), rodar `ia_test.ts` e fazer o deploy. O Gemini gratuito foi descartado: os termos do plano gratuito do Google usam o conteúdo para melhorar produtos, permitem leitura humana e pedem para não enviar dado sensível; exame é dado de saúde. Proposta: a leitura reservada é gasta mesmo se a IA falhar (a cota protege o custo); revisar se virar reclamação.
- Arquivar e excluir aluno (#179, regra 189), propostas a revisar: (a) a folha de opção do "⋯" **não está no Figma**: título com o nome e "Arquivar aluno" ou "Excluir aluno" e "Cancelar", os dois em contorno (design.md, folhas); (b) toast "Aluno reativado." e, depois de reativar, a tela vira a do aluno ativo (não volta a Arquivados); (c) mensagens novas em `src/lib/erros.ts` (até 60 caracteres, regra 155), com o nome no lugar de "Este aluno" nas telas: "[nome] já está com outro professor. Não dá para reativar.", "[nome] já aceitou o convite. Use Arquivar aluno." e "[nome] já está na sua lista, com outro cadastro."; (d) "Arquivados" sem alunos (depois de reativar o último) mostra "Nenhum aluno arquivado"; (e) não testado no celular nem no navegador com professor real.
- Jurídico (Fase 2).
- Agendar novo treino (#97, regra 187), propostas a revisar: (a) o toast depois de cancelar o agendamento é "Agendamento cancelado."; (b) descartar em "Alterar treino agendado" usa "O treino agendado continua como está" / "As mudanças feitas agora não são salvas."; (c) as mensagens ficaram `start_date_taken` "Já tem um treino começando nesse dia. Escolha outra data." e `scheduled_exists` "Já existe um treino agendado. Altere ou cancele esse antes."; (d) em "Alterar treino agendado", o botão de Dados salva direto ("Salvar alterações", como no Figma "Alterar agendado · 1"); (e) a linha "Dados do treino" usa o ícone `calendar_month`; (f) o aviso de Dados ao alterar o agendado para hoje continua o texto de Criar treino ("Fica ativo hoje e o anterior vai para o Histórico."), não o do Figma "Alterar agendado · 2". Não testado no celular.
- Histórico detalhado (#178, regra 188), propostas a revisar: (a) ficha nunca marcada no treino: "Não foi feita"; treino sem marcação: "nenhum treino feito"; (b) o período mostrado é o planejado (início e data de fim, como na lista), enquanto a carga usa o último dia ativo (véspera do seguinte); (c) o apoio do treino no professor leva também "N treinos feitos" (o Figma 5 · 3 não traz; o ticket pedia o mesmo texto do aluno com o nome antes); (d) séries, repetições e descanso em texto, como na ficha da regra 69, em vez dos `DataChip` do Figma; (e) o chip "Hoje: X kg" só aparece quando há carga ao fim do treino (sem ela, só o aviso, como no Figma).
