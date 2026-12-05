# Coach In · Desenho do banco de dados (para revisão)

Estado: **aplicado no Supabase** (0020 em 05/12/2026; 0019 em 30/11/2026; 0001 a 0005 em 27/10/2026, 0006 em 28/10/2026, 0008 em 29/10/2026, 0009 em 30/10/2026, 0010 e 0007 em 03/11/2026, 0012 em 04/11/2026, 0013 em 05/11/2026; a 0007 entrou depois da 0010; ver "Resultado da aplicação" no fim). As migrations foram testadas num Postgres 17 (PGlite) com a camada de autenticação do Supabase simulada (247 verificações, todas passando). Base de regras: `contexto-produto.md` (regras 1 a 122) e as decisões de 27/10 (arquivar na troca de professor, exercícios e cargas seguem o aluno).

Arquivos (em `supabase/`):

| Arquivo | Conteúdo |
|---|---|
| `migrations/20261027184620_accounts_and_invites.sql` | Contas, papéis, vínculo aluno-professor, perfil do aluno, convites |
| `migrations/20261027184731_exercises_and_workouts.sql` | Biblioteca de exercícios, treino > ficha > exercício, salvar treino |
| `migrations/20261027184830_records_requests_views.sql` | Marcações, cargas, solicitação de treino, aviso de treino novo, lista de alunos |
| `migrations/20261027184907_seed_predefined_exercises.sql` | 149 exercícios pré-definidos de musculação |
| `migrations/20261027192908_advisor_fixes.sql` | Correções do Advisor: `search_path` fixo, `(select auth.uid())` nas políticas, índices nas FKs (sem mudança de regra) |
| `migrations/20261028094329_workout_before_link.sql` | 0006 · Regra 122: professor cria e edita treino para convite pendente, expirado ou recusado (`save_workout` e leitura de treinos) |
| `migrations/20261029213932_invite_preview_teacher_unavailable.sql` | 0008 · Regras 133, 134 e 137: `get_invite_preview` devolve `state = 'teacher_unavailable'` (convite de aluno válido de professor bloqueado) e `already_linked` (a conta logada já é aluno ativo desse professor) |
| `migrations/20261030093359_invite_email_claim.sql` | 0009 · Regras 139 e 140 (#52): coluna `invites.email_sent_at` `claim_invite_email(token)` e `reissue_invite` recusando reenvio dentro de 60 s; confere o convite e o intervalo de 60 s antes da Edge Function `enviar-convite` enviar |
| `migrations/20261105150000_short_invite_token.sql` | 0014 · #118: `private.new_token()` gera 16 caracteres do alfabeto `23456789abcdefghjkmnpqrstuvwxyz` (31 símbolos, ~79 bits); convites antigos de 64 hex seguem valendo (só o hash é gravado). **Aplicada em 05/11/2026** (via MCP; registrada no Supabase como `short_invite_token`, com timestamp próprio). |
| `migrations/20261103174813_teacher_list_last_done_letter.sql` | 0010 · Regra 147 (1) (#79, feita no #77): coluna `last_done_letter` no fim da view `teacher_student_list`, a letra da ficha da marcação mais recente (empate no mesmo dia: `marked_at` mais recente) |
| `migrations/20261103190000_exercise_catalog.sql` | 0007 · Catálogo de exercícios: 249 pré-definidos (os 149 da 0004 renomeados no lugar, mesmo id), grupos musculares, equipamentos, apelidos, carga e medida; busca por apelido |
| `migrations/20261104110318_save_workout_limits.sql` | 0012 · Regras 149 (4) e 154 (2) (#100): `save_workout` valida semanas de 1 a 104, séries de 1 a 20, repetições ou tempo até 20 caracteres e descanso de 0 a 600; número gigante vira o código, não erro cru de inteiro; descanso em branco grava 0. Aplicada em 04/11/2026, pelo SQL Editor |
| `migrations/20261105121922_similar_exercises_order_hidden.sql` | 0013 · Regra 157 (6) e (7) (#93): `similar_exercises` ordena por nome igual, apelido igual, similaridade e nome, e ignora o que quem chama ocultou |
| `migrations/20261105200000_set_exercise_settings.sql` | 0011 · Regras 123 e 148 (#94): `set_exercise_settings` ajusta medida e modo de carga do exercício do próprio professor; não toca em carga nem histórico. O número foi reservado no #95; o que vale é a ordem pelo timestamp. Aplicada em 05/11/2026 via MCP, antes do merge (versão registrada `20261105211112`) |
| `migrations/20261111175653_student_without_invite.sql` | 0015 · Regra 164 (#135): `create_student` cria só o aluno (vínculo `invited`, sem convite); `send_student_invite(aluno)` gera o primeiro convite (7 dias a partir do envio; `invite_already_sent` se já houver convite, `student_already_linked`, `student_not_found`); `teacher_student_list` devolve `sem_convite` para o vínculo `invited` sem nenhum convite. `create_student_with_invite` fica como está (o app deixa de usar). **Aplicada em 11/11/2026** via MCP (versão `20261111175653`) |
| `migrations/20261112145537_my_request_status.sql` | 0016 · Fatia 7b (#143): `my_request_status()` devolve ao aluno o estado do pedido de novo treino (`none`, `open`, `acted`), para mostrar ou esconder "Cancelar solicitação" (regra 103) sem expor o treino agendado |
| `migrations/20261112180000_backfill_workout_seen.sql` | 0017 · #151 (regra 170): só dados. `private.backfill_workout_seen()` marca em `workout_seen`, para cada aluno com conta, o treino mais recente já começado com marcação dele e os anteriores, e roda uma vez. Sem mudar schema nem funções existentes. **Aplicada em 13/11/2026** (via MCP; registrada no Supabase como `20261113121930`). |
| `migrations/20261123131955_my_pending_student_invite.sql` | 0018 · Regra 173 (#157): `my_pending_student_invite()`, `accept_my_student_invite(id)` e `decline_my_student_invite(id)`, para o aluno sem professor tratar, sem o link, o convite pendente do e-mail confirmado da conta. `accept_student_invite` passa a usar as mesmas partes comuns (`private.*`), sem mudar o comportamento |
| `migrations/20261130120000_avaliacoes_fisicas.sql` | 0019 · Regras 178 a 186 (#170): avaliações físicas (bioimpedância). Tabelas `avaliacao_metricas`, `avaliacoes`, `avaliacao_medidas` e `avaliacoes_uso`; `private.configuracoes` (limite mensal ajustável); funções do aluno e leituras do comparativo. Ver "Avaliações físicas" abaixo |
| `migrations/20261205142751_arquivar_excluir_aluno.sql` | 0020 · Regra 189 (#179): motivo `archived_by_teacher`; `archive_student`, `unarchive_student` e `delete_student`; o professor lê os vínculos que arquivou (sem treino); o aluno arquivado por ele perde a leitura do treino e das marcações; `teacher_student_list` com `list_status = 'arquivado'` e a coluna `archived_at` no fim. Ver "Resultado da aplicação da 0020" |
| `tests/` | Simulação do Supabase, 619 verificações, `run.sh` (sobe um Postgres descartável) e `pglite/` (o mesmo, sem Postgres instalado) |

## 1. Como o banco funciona (5 ideias)

1. **O app só lê tabelas; toda escrita passa por funções.** Cada função confere papel, dono e regra de negócio no servidor. Sem isso, qualquer regra "só no app" poderia ser contornada. Todas as tabelas têm RLS ligada e o `anon` não lê nada.
2. **Papel fica em `profiles`, nunca em `user_metadata`** (que o usuário consegue editar). O mesmo e-mail tem um único papel (regra 87). O administrador é criado fora do app (instrução no fim da migration 0001); nenhuma função consegue criar ou promover administrador.
3. **O vínculo (`students`) é o centro.** O professor cadastra o aluno antes de ele ter conta; a linha nasce `invited`, vira `active` quando o aluno aceita o convite e `archived` quando ele troca de professor, vira professor ou o professor o arquiva (regra 189, motivo `archived_by_teacher`, reversível). O professor exclui o vínculo `invited` (regra 189). Todo dado de treino (treinos, marcações, solicitações) pendura no vínculo. Cargas e perfil pendem na **conta** do aluno, porque seguem ele.
4. **Estados são derivados, não gravados.** Treino agendado, ativo, concluído e encerrado saem das datas, no fuso do aluno. O mesmo vale para "pedido atendido" e "professor já agiu". Não existe rotina diária que "vire" o treino.
5. **Ações offline são idempotentes** (`client_action_id`) e valem pela **hora em que o aluno agiu**, não pela hora do envio (regra 116).

## 2. Tabelas

| Tabela | Para que serve | Observações |
|---|---|---|
| `profiles` | Uma por conta: papel, status (ativo/bloqueado), nome, e-mail, fuso | Criada por gatilho ao cadastrar; todo mundo nasce aluno |
| `students` | Vínculo aluno-professor (e cadastro prévio) | `invited` / `active` / `archived`; um vínculo ativo por conta; arquivado guarda o motivo (`teacher_switch`, `became_teacher` ou, desde a 0020, `archived_by_teacher`) |
| `student_profiles` | Perfil do aluno (nascimento, telefone, altura, peso, restrições) | Por conta, não por vínculo; guarda quando aceitou o aviso e quando concluiu (retomar o passo 2) |
| `student_profile_changes` | Histórico de cada edição do perfil | Alimentado por gatilho; hoje só o aluno lê, para o histórico de peso futuro |
| `invites` | Convites de aluno (7 dias) e de professor (1 dia) | Só o hash do token é gravado; reenviar substitui o anterior; "Agora não" vira `declined` |
| `exercises` | Biblioteca (pré-definidos e criados por professor) | Nunca excluídos (um gatilho impede até para o dono); nome normalizado sem acento/caixa. Desde a 0007: `slug` e `catalog_version` (só pré-definidos), `aliases` e `aliases_normalized` (busca), `load_mode` (`required`, `optional`, `none`), `measure` (`reps`, `time`) |
| `muscle_groups` | Lista fechada de grupos musculares (15) | 0007. `exercises.muscle_group` aponta para ela; só migration escreve |
| `equipment` | Lista fechada de equipamentos (55, em categorias) | 0007. Só migration escreve |
| `exercise_equipment` | Equipamentos de cada exercício (posição 1 = principal) | 0007. Lê quem lê o exercício; só migration escreve |
| `exercise_hidden` | "Ocultar da busca", por professor | |
| `workouts` | Treino: nome, início, semanas, fim calculado, frequência em texto | Um treino por data de início por aluno |
| `workout_days` | Fichas, com letra fixa | Remoção lógica; letra nunca reaproveitada. **Planejado (regra 126, depois da fatia 4):** `cardio_equipment` (`treadmill`/`bike`/`stairs`/`elliptical`/`free`) e `cardio_minutes` (1 a 180), `cardio_minutes` pode ser nulo (tempo em branco), mas só existe com equipamento preenchido; só indicação, sem marcação |
| `workout_exercises` | Exercício dentro da ficha (séries, reps, descanso, observação) | |
| `completions` | Treino feito (ficha + data) | Único por ficha e dia; guarda hora da ação e do recebimento |
| `student_exercise_loads` / `load_history` | Carga atual e histórico de edições | Por conta e exercício; o histórico guarda o nome do exercício |
| `training_requests` | Solicitação de novo treino. **Inativa no app desde 12/11/2026 (regra 169), sem uso; remover só se a funcionalidade for descartada de vez** | Só `open`, `canceled`, `closed` gravados |
| `workout_seen` | Controle do pop-up "Seu treino novo chegou" | Uma vez por treino |
| `avaliacao_metricas` | Catálogo fechado das 30 medidas da regra 182: unidade padrão, unidades aceitas, faixa plausível e ordem | 0019. Só migration escreve; todo logado lê |
| `avaliacoes` | Exame de bioimpedância: data, aparelho, origem (`ia`/`manual`), status (`rascunho`/`confirmada`) | 0019. Por **conta** do aluno (segue o aluno entre professores, como o perfil). Rascunho pode ficar sem data; `altura_exame_cm` só existe no rascunho (conferência com o perfil) e é apagada ao confirmar |
| `avaliacao_medidas` | Uma linha por medida presente: valor, unidade, `origem_valor` (`lido`/`calculado`/`digitado`), faixa do aparelho, escala, alerta | 0019. Medida ausente = sem linha. `alerta` (`fora_do_plausivel`, `unidade_estranha`, `soma_nao_confere`) só no rascunho |
| `avaliacoes_uso` | Leituras por IA do aluno no mês (regra 184) | 0019. Não diminui ao descartar |
| view `teacher_student_list` | Lista de alunos do professor já com status, treino atual, agendado, pedido (**colunas `has_open_request`, `request_cancelable` e `request_created_at`: inativas no app desde 12/11/2026, regra 169, sem uso; remover só se a funcionalidade for descartada de vez**) e último treino (data em `last_done_on` e ficha em `last_done_letter`, 0010) | Calculada no fuso de cada aluno; respeita a RLS de quem consulta |

## 3. Quem enxerga o quê

| Dado | Aluno | Professor | Administrador |
|---|---|---|---|
| Conta / perfil | Própria; nome dos seus professores (atuais e antigos) | Própria; alunos **ativos** dele | Própria; só professores |
| Vínculos | Os próprios, **inclusive arquivados** | Os próprios, **menos arquivados** (desde a 0020, vê os que **ele** arquivou: nome, e-mail e data, para "Arquivados") | Nenhum |
| Perfil de saúde, telefone | Próprio | Só de alunos ativos dele | Nenhum |
| Treinos | Os próprios (também de professores antigos); o **agendado fica oculto**; do vínculo **arquivado pelo professor**, nenhum (nem as marcações; 0020) | Os de alunos ativos dele e de convite pendente, expirado ou recusado (regra 122) | Nenhum |
| Marcações e cargas | Próprias | De alunos ativos dele; cargas só de exercícios que **ele** enxerga | Nenhum |
| Exercícios | Pré-definidos + os que aparecem nos treinos/cargas dele (mesmo de professor antigo) | Pré-definidos + os que ele criou | Nenhum |
| Convites | Pré-visualização pelo link (sem login) | Os que ele enviou | Os de professor |
| Avaliações físicas (0019) | Próprias, rascunhos inclusive; a própria cota | Só as **confirmadas** de alunos **ativos** dele (todas, também as feitas com professor antigo), sem escrita | Nenhuma |

Conta **bloqueada** perde acesso a tudo, mas ainda lê o próprio perfil (para mostrar a tela de bloqueio). Aluno de professor bloqueado continua vendo e marcando o treino ativo (regra 96).

## 4. Funções (o "API" do app)

**Convites e conta:** `get_invite_preview` (aceita sem login), `create_student` (cadastro sem convite, regra 164), `send_student_invite` (primeiro convite do aluno sem convite), `create_student_with_invite` (antiga: cadastro já com convite; o app não usa mais), `create_teacher_invite`, `reissue_invite` (reenviar, gerar novo, corrigir e-mail), `accept_student_invite` (exige confirmar a troca se já tem professor), `accept_teacher_invite`, `decline_invite`, `my_pending_student_invite`, `accept_my_student_invite` e `decline_my_student_invite` (convite pendente do e-mail da conta, sem o link, regra 173), `claim_invite_email` (só a Edge Function `enviar-convite` chama, com o JWT de quem envia), `set_teacher_status` (bloquear/desbloquear, encerra as sessões), `admin_teacher_student_counts`, `accept_data_notice`, `save_student_profile`, `delete_my_account`.

**Biblioteca:** `search_exercises` e `similar_exercises` (olham o nome e, desde a 0007, os apelidos; desde a 0013, `similar_exercises` ordena por nome igual, apelido igual, similaridade e nome, e ignora o que quem chama ocultou), `create_exercise` (desde a 0007 com 4 parâmetros: nome, grupo, `load_mode`, `measure`; o grupo precisa estar em `muscle_groups`), `set_exercise_settings` (desde a 0011: medida e modo de carga do exercício do próprio professor; predefinido recusa com `exercise_predefined`, de outro professor com `exercise_not_found`; carga, histórico e o `reps` das fichas não mudam), `set_exercise_hidden`.

**Vínculo (0020, regra 189):** `archive_student(aluno)` (só o professor dono e só vínculo ativo; repetir não muda nada; `student_not_active`), `unarchive_student(aluno)` (só o que ele arquivou; `student_has_other_teacher` com outro vínculo ativo, `student_already_listed` se o ativo é com ele mesmo, `student_unavailable` se a conta virou professor ou está bloqueada), `delete_student(aluno)` (só vínculo `invited`; apaga, por cascata, treinos, fichas, exercícios, convites e avisos de treino novo; `student_already_active` se o aluno aceitou). Os três dão `student_not_found` para vínculo de outro professor ou arquivado por troca ou por virar professor.

**Treino:** `save_workout` (cria ou edita o treino inteiro de uma vez; desde a 0012 confere os limites: semanas de 1 a 104, séries de 1 a 20, repetições ou tempo até 20 caracteres, descanso de 0 a 600), `cancel_scheduled_workout`.

**Aluno:** `mark_done`, `undo_done`, `set_load`, `pending_new_workout_notice` e `acknowledge_new_workout` (pop-up "Seu treino novo chegou", usadas pela home do aluno desde o #151, regra 170; `private.backfill_workout_seen()`, da 0017, fica fora da API, sem `EXECUTE` para `anon` e `authenticated`). **Inativas no app desde 12/11/2026 (regra 169), sem uso; remover só se a funcionalidade for descartada de vez:** `request_new_workout`, `cancel_training_request` e `my_request_status` (só leitura: estado do pedido, `none`/`open`/`acted`).

**Avaliações físicas (0019, regras 178 a 186):** escrita só do aluno com vínculo ativo (regra 91; senão `no_teacher_link`): `criar_avaliacao_manual(data, aparelho, medidas)` (nasce confirmada, não conta no limite), `reservar_leitura_avaliacao()` (a Edge Function da fatia 2 chama **antes** de mandar o exame à IA; devolve quantas restam; `limite_mensal`), `criar_rascunho_avaliacao(data, aparelho, altura_cm, medidas)` (só a Edge Function chama, com o JWT do aluno). Sem exigir vínculo: `confirmar_avaliacao(id, data, aparelho, medidas)`, `descartar_avaliacao(id)` (só rascunho) e `cota_leitura_avaliacoes()` (`{limite, usados, restantes}`). Leituras `security invoker` (respeitam a RLS, aluno e professor): `comparar_avaliacoes(base, atual)` (as 8 medidas da regra 186 com base, atual, variação e `aparelhos_diferentes`) e `serie_avaliacoes(base, atual)` (massa de gordura e massa magra de cada exame confirmado entre os dois, com a variação desde o base).

**Erros** são códigos curtos para o app traduzir para pt-BR, por exemplo: `invite_expired`, `invite_replaced`, `invite_used`, `invite_declined`, `email_mismatch`, `switch_requires_confirmation`, `scheduled_exists`, `start_in_past`, `workout_needs_day`, `day_needs_exercise`, `date_out_of_range`, `workout_not_current`, `professor_already_acted`, `request_already_open`, `exercise_exists`, `muscle_group_invalid`, `load_mode_invalid`, `measure_invalid`, `phone_invalid`, `height_invalid`, `weight_invalid`, `forbidden`. A lista completa sai de `grep "raise exception" supabase/migrations/*.sql`.

## 5. Decisões que tomei e você precisa confirmar

Estes pontos **não estavam definidos** nos documentos ou eram ambíguos. Cada um está testado, mas é fácil mudar agora e caro depois.

1. **Editar o treino ativo também exige ao menos 1 ficha e 1 exercício por ficha.** A regra 104 diz que editar "não bloqueia nada"; interpretei como "sem bloqueio por causa das marcações".
2. **No treino ativo, início e número de semanas não mudam** (só nome, frequência, fichas e exercícios). Coerente com "início e fim são fixos". Para mudar o prazo, o professor cria outro treino.
3. ~~Só dá para criar treino para aluno com vínculo ativo.~~ **Revogada em 27/10 (regra 122):** professor também cria treino para convite pendente, expirado ou recusado; arquivado segue bloqueado. Aplicada pela 0006.
4. **Um aluno não pode ter dois treinos com a mesma data de início.** Se o professor quiser trocar o treino que começa hoje, ele edita o ativo.
5. **Marcar vale só para o treino ativo e para datas entre o início dele e hoje (no fuso do aluno).** Marcação feita offline em ficha que o professor removeu **depois** vale; feita depois da remoção, não.
6. **Cargas na visão do professor:** ele vê só cargas de exercícios que enxerga (pré-definidos ou criados por ele). O professor novo não vê as cargas do exercício privado do professor antigo, mas o aluno vê.
7. **O pop-up "Seu treino novo chegou" também aparece para o primeiro treino** depois de vincular o professor.
8. **Aluno que vira professor** (regra 93): o vínculo é arquivado com o motivo `became_teacher`; dados ficam guardados, sem acesso.
9. **Telefone é guardado no padrão internacional** (`+5531999990001`). O app deve normalizar (+55 por padrão) antes de enviar.
10. **Cadastro duplicado:** o mesmo professor não cadastra dois alunos ativos com o mesmo e-mail.
11. **Convite de professor recusado ou vencido:** o administrador reemite; o histórico ("Recusou o convite em dd/mm") permanece.
12. **Professor bloqueado:** convites que ele enviou antes não podem mais ser aceitos (`teacher_unavailable`).

## 6. O que NÃO está no SQL (vai para o app, Edge Functions e configuração)

- **Ativar professor sem conta** (regra 93, e-mail sem cadastro): Edge Function **`ativar-professor`** (#51), a primeira do repositório. Recebe `{ token, senha }`; confere a senha (regra 78) e o convite por `get_invite_preview` (de professor, válido, e-mail ainda sem conta); cria a conta **já confirmada com o e-mail do convite** (nunca um e-mail vindo do app), entra com ela num cliente só da chamada e chama `accept_teacher_invite`. Se o banco recusar o aceite, **apaga a conta criada**; se a resposta do aceite se perder, confere se a conta já virou professor antes de apagar. O app, ao achar o convite já usado, tenta entrar com a mesma senha (a ativação anterior pode ter dado certo). Erros em `{ error: "codigo" }` (novo: `email_has_account`), traduzidos em `src/lib/erros.ts`; o app chama por `chamarFuncao()` de `src/lib/funcoes.ts` e depois entra com e-mail e senha. Sem migration.
  - **Base das Edge Functions** (reaproveitada pelo e-mail, #52): código em `supabase/functions/<nome>/` (`index.ts` só liga ao Supabase; a lógica fica num módulo puro com testes `*_test.ts`), utilitários em `supabase/functions/_shared/` (CORS e JSON). CI: job "Edge Functions" roda `deno check` e `deno test`. Local: `npx -y deno@2 test supabase/functions`.
  - **Risco aceito (29/10/2026, MVP):** o link é a prova de dono do e-mail. Quem tiver o link (ex.: repassado por engano) cria a conta com aquele e-mail sem confirmá-lo. Mitigação: uso único, vale 1 dia e vai só ao e-mail convidado; o dono pode recuperar por "Esqueci a senha".
  - **Chaves:** a chave secreta só existe no ambiente da função (`SUPABASE_SECRET_KEYS`, com `SUPABASE_SERVICE_ROLE_KEY` de reserva), nunca no app nem no repositório.
  - **Deploy:** pelo MCP do Supabase (`deploy_edge_function`, arquivos `index.ts`, `ativar.ts` e `../_shared/http.ts`), com **`verify_jwt = false`**: quem chama ainda não tem conta, e o que autoriza é o token do convite.
- **Enviar o convite por e-mail** (regras 136, 138, 139 e 140): Edge Function **`enviar-convite`** (#52), sobre a base do #51. Recebe só `{ token }` (qualquer outro campo, como URL ou e-mail, é ignorado) e chama `claim_invite_email` **como quem pediu o envio** (o JWT do app segue na chamada; `verify_jwt = true`). O banco confere: convite de aluno só do professor dono; de professor, só administrador; pendente e no prazo (senão `invite_used`, `invite_replaced`, `invite_expired`, `invite_declined`); com e-mail (`invite_no_email`); e **nenhum envio ao mesmo aluno e e-mail (ou ao mesmo e-mail de professor) nos últimos 60 s** (`too_many_emails`; olha os convites da pessoa, porque reenviar cria um convite novo; corrigir o e-mail não espera). **`reissue_invite` também recusa com `too_many_emails`** nesse caso, **antes** de trocar o link, para o link recém-enviado não morrer sem o novo sair; e `claim_invite_email` recusa aluno que já não está como convidado (`student_already_linked`). O nome de quem convidou vai numa linha só, com até 60 caracteres (ele é editável e chega com o remetente oficial). Marca `email_sent_at` (a tentativa conta: se o SMTP falhar, o link segue valendo e o app mostra a espera) e devolve tipo, e-mail do convite e nome de quem convidou. A função monta o link com o segredo **`APP_URL`** + `/c/` + token (rota curta que redireciona para `/convite/`), envia pelo SMTP próprio (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`; remetente "Coach In") com os textos de `docs/email-convites-pt-br.md`, e **nunca registra o token** (troca por `[token]` em qualquer log). Falha do SMTP: `email_send_failed`; limite do provedor: `too_many_emails`. Deploy pelo MCP (`index.ts`, `enviar.ts`, `textos.ts`, `../_shared/http.ts`) com **`verify_jwt = true`**.
- **Ler exame de bioimpedância por IA** (regras 178 a 184, #171, fatia 2 da etapa Avaliações físicas): Edge Function **`extrair-bioimpedancia`**, sobre a base do #51. Recebe o **arquivo no corpo** (PDF ou imagem; o tipo é conferido pelos primeiros bytes, até **10 MB**, limite nosso porque o Supabase não documenta limite de corpo) e **nunca o guarda** (regra 179: sem Storage, lido na memória e descartado). Chama o banco **como o aluno** (JWT do app, `verify_jwt = true`). Ordem: validar tipo e tamanho (`arquivo_invalido`, **sem gastar cota**) → `reservar_leitura_avaliacao` (`limite_mensal`; `no_teacher_link`, `forbidden` e `not_authenticated` passam como vieram) → IA → `criar_rascunho_avaliacao` → `{ avaliacao_id }` (o app abre a revisão lendo do banco). PDF digital: o texto é extraído no servidor (`unpdf`) e é o que vai à IA; sem texto (escaneado) ou se a extração falhar, vai o PDF inteiro; foto vai como imagem. IA: API da Anthropic, modelo **`claude-sonnet-5-5`**, saída em formato fixo por tool use (`registrar_exame`, `strict`, `tool_choice` automático porque o Sonnet 5.5 recusa o forçado; fallback no servidor `fallbacks: "default"`): data, marca e modelo do aparelho, altura (só conferência) e, para cada uma das 30 chaves de `avaliacao_metricas` **presente** no exame, valor, unidade, faixa e escala (gordura visceral); medida ausente simplesmente não vai em `p_medidas`. A IA não calcula nada: massa magra e % de água ficam com o banco (regra 182). Erros `{ error: "codigo" }`: `arquivo_invalido` (400), `limite_mensal` (429), `no_teacher_link`/`forbidden` (403), `falha_leitura` (422: a IA não achou números, a chamada à IA falhou ou o banco recusou o rascunho com `medidas_vazias`, `medida_invalida` ou `metrica_invalida`) e `erro_desconhecido` (500); os novos `arquivo_invalido` e `falha_leitura` estão em `src/lib/erros.ts`. **A leitura reservada fica gasta mesmo se a IA falhar** (a cota protege o custo, regra 184; o app oferece digitar). **Segredo:** `ANTHROPIC_API_KEY`, só no ambiente da função (nunca no repositório). **Situação (30/11/2026): não implantada** (sem secret e sem deploy; a leitura por IA foi adiada para não gerar custo, e os alunos digitam os valores). **Log:** só nomes de erro e status, nada do exame (testado). Testes em Deno: parsing, montagem do `p_medidas` com o exame de referência (InBody de 14/09/2026, sem o nome da pessoa: o PDF original não é versionado), validação do arquivo, ordem das chamadas, 6ª leitura do mês e mapeamento de erros; o teste com a API real é opt-in (`ANTHROPIC_API_KEY` + `--allow-env --allow-net`, `ia_test.ts`). Deploy pelo MCP (`index.ts`, `extrair.ts`, `ia.ts`, `../_shared/http.ts`) com **`verify_jwt = true`**.
- **E-mail:** configurar SMTP próprio (o padrão do Supabase tem limite baixo) e os textos em pt-BR (confirmar e-mail, redefinir senha, convites).
- **Autenticação (painel do Supabase), configurada em 28/10/2026:** confirmação de e-mail ligada; senha mínima de 8 com letras e dígitos; validade dos links de e-mail de 1 dia (`Email OTP expiration` = 86400, regras 88 e 89); SMTP próprio (Gmail com senha de app, trocar por provedor transacional e domínio próprio antes do lançamento); textos dos e-mails em pt-BR (`docs/email-templates-pt-br.md`, 5 modelos; o "Invite user" não é usado). **Sessão de 30 dias sem uso:** o campo `Inactivity timeout` só existe no plano Pro; decidido controlar no app, sem plano Pro por enquanto (regra 121, feito na fatia 1, #18: `src/lib/inatividade.ts` guarda o último uso no aparelho; vencida, a sessão sai só neste aparelho e o Login mostra "Entre de novo"). URLs de retorno (Authentication → URL Configuration, #14): Site URL `https://coachin.vercel.app`; Redirect URLs `https://coachin.vercel.app/**`, `https://coachin-*-viniciushp01s-projects.vercel.app/**` (previews) e `http://localhost:5173/**`. "Secure password change" desligado. E-mails de confirmação e de nova senha testados com conta real em 28/10/2026.
- **Regras de tela em TypeScript** (módulo puro e testado): "Ficha de hoje", "Semana 3 de 8", descanso após 2 dias, resumo do mês. Têm de rodar também offline.
- **Fila offline (PWA):** guardar ações no aparelho com um `client_action_id` e a hora da ação; enviar ao abrir o app. As funções já aceitam reenvio.
- **Fuso:** o app deve atualizar `profiles.timezone` a cada abertura com conexão.
- **Limite de tentativas** em login, criação de conta e pré-visualização de convite (a regra 83 revela se o e-mail tem conta).

## 7. Antes de aplicar no Supabase de verdade

Testei localmente com a autenticação **simulada**. Três pontos só se confirmam no projeto real, e a primeira aplicação deve ser acompanhada:

1. O gatilho em `auth.users` que cria o perfil, `delete from auth.users` (excluir conta) e `delete from auth.sessions` (bloquear professor) dependem de permissões do schema `auth`. Cadastre um usuário de teste, bloqueie e exclua uma conta de teste logo após aplicar.
2. Rodar o **Security Advisor** do Supabase depois (alertas de RLS ou de função sem `search_path`).
3. Criar o administrador conforme o comentário no fim da migration 0001.

**Ordem de aplicação:** os arquivos de `supabase/migrations/`, na ordem do timestamp do nome (0001 accounts_and_invites, 0002 exercises_and_workouts, 0003 records_requests_views, 0004 seed_predefined_exercises, 0005 advisor_fixes, 0006 workout_before_link, 0008 invite_preview_teacher_unavailable, 0009 invite_email_claim, 0010 teacher_list_last_done_letter, 0007 exercise_catalog, que roda depois da 0010, 0012 save_workout_limits, 0013 similar_exercises_order_hidden, 0014 short_invite_token, 0011 set_exercise_settings, 0015 student_without_invite, 0016 my_request_status, 0017 backfill_workout_seen, 0018 my_pending_student_invite, 0019 avaliacoes_fisicas, 0020 arquivar_excluir_aluno, a última), no projeto `kfjjiajxgbsqpuskxbzb`. Só o Claude Code aplica (MCP), e gera os tipos TypeScript em seguida.

**Rodar os testes:** `supabase/tests/run.sh` (precisa de Postgres 16 instalado e Linux/WSL/macOS; sobe e derruba um banco descartável) ou, sem Postgres (Windows), `npm --prefix supabase/tests/pglite install` e `node supabase/tests/pglite/run.mjs` (Postgres 17.5 em WebAssembly, PGlite 0.4.6, banco em memória, um comando por transação como o `psql -f`; `--sem-pgcrypto` troca `digest` e `gen_random_bytes` por equivalentes nativos só no harness). Os dois devem terminar com "TODOS OS TESTES PASSARAM".

### Resultado da aplicação (27/10/2026)

- Projeto `kfjjiajxgbsqpuskxbzb` (Postgres 17). Criados: 15 tabelas (todas com RLS), 26 funções em `public`, 23 em `private`, 149 exercícios pré-definidos.
- **Item 1 confirmado:** cadastro de usuário de teste criou o perfil como aluno (e-mail em minúsculas); `set_teacher_status` chamado pelo admin bloqueou o professor e apagou a sessão dele em `auth.sessions`; `delete_my_account` chamado pelo aluno apagou a conta em `auth.users` e o perfil por cascata. Usuários de teste removidos.
- **Item 2 (Security Advisor):** nenhum alerta de RLS. Alertas que ficaram:
  - `function_search_path_mutable` (11 funções), `auth_rls_initplan` (18 políticas) e `unindexed_foreign_keys` (7): **corrigidos pela 0005** (27/10/2026). A 0005 foi testada antes com os 203 testes, num Postgres 17 em WebAssembly (PGlite), porque esta máquina não tem Postgres nem WSL.
  - `anon/authenticated_security_definer_function_executable` nas funções RPC: **intencional** (é o desenho: toda escrita passa por função que confere papel; `get_invite_preview` é aberta para o link de convite).
  - `auth_leaked_password_protection`: configuração do painel (Authentication > Policies), não do SQL. **Decidido em 12/11/2026: não ligar por ora** (basta a proteção básica do plano gratuito); WARN aceito, reavaliar se o plano mudar.
  - Desempenho, aceitos: `multiple_permissive_policies` (uma política por papel, de propósito, para ficar legível) e `unused_index` (o banco ainda não tem dados).
- **Item 3 (administrador):** criado (conta criada pelo painel e promovida a `admin`; é o único administrador).
- Tipos TypeScript gerados em `supabase/database.types.ts`.

### Resultado da aplicação da 0006 (28/10/2026)

- **Antes:** banco real conferido (corpo de `save_workout` e políticas iguais aos arquivos; texto das 0001 a 0005 idêntico ao gravado em `schema_migrations`, por md5).
- **Testes (PGlite, Postgres 17.5):** antes da 0006, 203 verificações; os testes novos falham sem ela (`student_not_found`). Com a 0006, **239 verificações** (36 novas na seção 15: criar e editar ativo/agendado para convite pendente, expirado e recusado; leitura do professor e bloqueio de outro professor; aceite com treino já pronto e pop-up; agendado oculto até a data; reenvio mantém o treino; arquivado por troca ou por virar professor dá `student_not_found`; regras de data; lista segue `convite_*`).
- **Aplicação:** registrada como versão `20261028094329` (arquivo local renomeado para essa versão; texto idêntico por md5).
- **Advisor:** igual ao anterior. Segurança: funções RPC `security definer` (1 para `anon`, `get_invite_preview`; 23 para `authenticated`) e `auth_leaked_password_protection`. Desempenho: `multiple_permissive_policies` (9) e `unused_index` (16). Nenhum alerta novo.
- **Tipos:** sem diferença (nenhuma assinatura mudou); `database.types.ts` mantido.
- **Teste de fumaça no projeto real**, num bloco desfeito ao final (nada gravado): professor de teste cadastra aluno sem conta, cria treino com início hoje, lê o treino (1) e a lista mostra `convite_pendente`; com o vínculo arquivado, `save_workout` dá `student_not_found`. Depois: 1 usuário (o administrador), 149 exercícios, nenhum aluno ou treino.

### Resultado da aplicação da 0008 (29/10/2026, issue #53)

- **O que muda:** só `get_invite_preview` (`create or replace`, mesma assinatura e mesmo `search_path`, grants mantidos). Precedência da regra 137: usado, substituído, vencido e recusado vêm antes, então só o convite de aluno válido vira `teacher_unavailable` quando o professor do cadastro (`students.teacher_id`, o mesmo que o `accept_student_invite` confere) está bloqueado; desbloqueado no prazo, volta a `valid`. O campo novo `already_linked` só fala da conta de quem abre (`auth.uid()`); sem login ou em convite de professor é `false`.
- **Testes (PGlite, Postgres 17.5):** os testes novos falham sem ela. Com a 0008, **247 verificações** (seções 10 e 11: prévia de professor bloqueado, desbloqueio, recusado antes do bloqueio, `already_linked` para o aluno do mesmo professor, para outro aluno e sem login).
- **Aplicação:** registrada como versão `20261029213932` (arquivo local renomeado para essa versão; texto idêntico por md5). Conferido: `get_invite_preview('lixo')` devolve `invalid`; `EXECUTE` para `anon` e `authenticated`; `search_path=public, extensions`.
- **Advisor:** sem alerta novo do SQL. Segurança: funções RPC `security definer` (1 para `anon`, `get_invite_preview`; 23 para `authenticated`), `auth_leaked_password_protection` e `auth_otp_long_expiry` (configuração do Auth no painel, validade do link de e-mail acima de 1 hora; não vem desta migration). Desempenho: `multiple_permissive_policies` (9) e `unused_index` (10).
- **Tipos:** sem diferença (`get_invite_preview` devolve `Json`); `database.types.ts` mantido.

### Resultado da aplicação da 0009 (30/10/2026, issue #52)

- **O que muda:** coluna `invites.email_sent_at`; `private.invite_email_recent` (sem execute direto); `claim_invite_email` (nova, `security definer`, `search_path=public, extensions`, `EXECUTE` só para `authenticated`); `reissue_invite` (`create or replace`, mesma assinatura e grants) passa a recusar com `too_many_emails` antes de trocar o link.
- **Testes (PGlite, Postgres 17.5):** os testes novos falham sem ela. Com a 0009, **266 verificações**.
- **Aplicação:** registrada como versão `20261030093359` (arquivo local renomeado para essa versão). Conferido: `anon` sem `EXECUTE` em `claim_invite_email`; helper privado sem `EXECUTE` para `anon`/`authenticated`.
- **Advisor:** sem alerta novo além do padrão já aceito (`claim_invite_email` entra na lista de RPCs `security definer` para `authenticated`, agora 24).
- **Tipos:** regerados; `email_sent_at` e `claim_invite_email` em `database.types.ts`.
- **Edge Function:** `enviar-convite` publicada (versão 1, `verify_jwt = true`).

### Resultado da aplicação da 0010 (03/11/2026, issues #77 e #79)

- **O que muda:** só a view `teacher_student_list` (`create or replace view`, `security_invoker` e grants mantidos). Coluna nova `last_done_letter` no fim; o `lateral` do último treino passa a pegar a marcação mais recente (`done_on` e depois `marked_at`, desc) com a letra de `workout_days`. `last_done_on` não muda de valor.
- **Testes (PGlite, Postgres 17.5):** os testes novos (seção 8) falham sem ela. Com a 0010, **270 verificações**.
- **Aplicação:** registrada como versão `20261103174813` (arquivo local renomeado para essa versão). Conferido: colunas na mesma ordem, `last_done_letter` no fim, `security_invoker=true`, `SELECT` só para `authenticated`.
- **Advisor:** sem alerta novo (as mesmas 24 RPCs `security definer` para `authenticated`, `get_invite_preview` para `anon` e os dois avisos do Auth).
- **Tipos:** regerados; sem diferença em relação ao `last_done_letter` já acrescentado em `database.types.ts`.

### Resultado da aplicação da 0007 (03/11/2026, issue #3)

- **Especificação e dados:** `docs/contexto/catalogo-exercicios.md` e `docs/contexto/exercicios.catalogo.json`.
- **Testes:** 305 verificações no PGlite, com a 0007 rodando depois da 0010 (ordem real de aplicação) (35 novas na seção 6b; dois testes antigos passaram a usar os nomes novos "Puxada alta aberta" e "Tríceps na polia com corda").
- **Travas:** a migration para com erro se um dos 149 pré-definidos não for achado pelo nome da 0004, e avisa (NOTICE) se um professor já tiver exercício com nome igual ao de um do catálogo.
- **Aplicação manual:** o `apply_migration` do MCP voltou "declined" três vezes, sem mostrar tela de aprovação (um teste com `update` e `drop table` em transação desfeita também foi recusado, e um sem eles passou; a causa ainda não está clara, ver a 0012). Por decisão do usuário, a migration rodou no SQL Editor do painel com **"Run without RLS"**: a opção "Run with RLS" deu `relation "_catalog" does not exist`, provavelmente por mexer nas tabelas temporárias, e não deixou nada no banco. A própria migration liga o RLS nas 3 tabelas novas.
- **Registro:** versão `20261103190000` (nome do arquivo), inserida à mão em `supabase_migrations.schema_migrations`, sem o texto em `statements`.
- **Conferido no banco:** 249 pré-definidos com slug, 15 grupos, 55 equipamentos, 305 ligações exercício-equipamento, nenhum exercício sem equipamento; carga 195 `required`, 16 `optional` e 38 `none`; 5 por tempo; RLS ligado e 3 políticas; `SELECT` só para `authenticated`; `create_exercise` de 4 parâmetros, sem `anon`; nenhuma tabela temporária sobrando.
- **Advisor:** sem alerta novo (as mesmas 24 RPCs `security definer` para `authenticated`, `get_invite_preview` para `anon` e os dois avisos do Auth).
- **Tipos:** regerados; `exercises` com as colunas novas, `equipment`, `exercise_equipment`, `muscle_groups` e `create_exercise` novo em `database.types.ts`.
- **Efeito visível:** 61 exercícios mudam de nome e 11 de grupo (ids iguais). Não há fichas reais ainda.

### Resultado da aplicação da 0013 (05/11/2026, issue #93)

- **O que muda:** só o corpo de `similar_exercises` (`create or replace`, mesma assinatura e grants; continua `security invoker`).
- **Testes (PGlite, Postgres 17.5):** **342 verificações**; o de apelido exato falha sem a migration.
- **Aplicação:** pelo `apply_migration` do MCP, versão `20261105121922` (nome do arquivo). Conferido no banco: `security invoker`, execução para `authenticated` e não para `anon`, filtro de ocultos presente.
- **Tipos:** a assinatura não mudou; `database.types.ts` fica igual.
- **Security Advisor:** nenhum alerta novo sobre esta função.
- **Revisão:** em agente separado, antes de aplicar, sem problema bloqueante.
- **Não testado no projeto real:** chamar a função como professor logado (só nos testes do PGlite).

### Resultado da aplicação da 0012 (04/11/2026, issue #100)

- **O que muda:** só o corpo de `save_workout` (`create or replace`, mesma assinatura e grants).
- **Testes (PGlite, Postgres 17.5):** **336 verificações**.
- **Aplicação manual:** o `apply_migration` do MCP voltou "declined" sem tela, apesar de a migration não ter `drop` (só um `delete` no corpo da função). Por decisão do usuário, rodou no SQL Editor. A 0008 a 0010 passaram pelo MCP em outras sessões, então a causa pode ser o `delete`, ou a sessão. Se acontecer de novo, não insista: vá ao SQL Editor, com "Run without RLS" se aparecerem as duas opções.
- **Registro:** versão `20261104110318` (nome do arquivo), inserida à mão em `supabase_migrations.schema_migrations`, sem o texto em `statements`.
- **Conferido no banco:** os limites novos estão no corpo da função; uma só versão de `save_workout`; `EXECUTE` para `authenticated` e não para `anon`.
- **Advisor:** sem alerta novo (as mesmas 24 RPCs `security definer` para `authenticated`, `get_invite_preview` para `anon` e os dois avisos do Auth).
- **Tipos:** não regerados: a assinatura é a mesma e nenhuma tabela mudou.

### Resultado da aplicação da 0015 (11/11/2026, issue #135)

- **O que muda:** `create_student` e `send_student_invite` (novas, `security definer`, `search_path=public, extensions`, `EXECUTE` só para `authenticated`); `teacher_student_list` (`create or replace view`, mesmas colunas, `security_invoker` e grants mantidos) passa a devolver `list_status = 'sem_convite'` para o vínculo `invited` sem nenhuma linha em `invites`. `create_student_with_invite`, `reissue_invite` e `claim_invite_email` não mudam: depois do primeiro envio, reenviar segue por `reissue_invite`, e o intervalo de 60 s (regra 139) conta do envio por e-mail do convite novo.
- **`save_workout` e a leitura de treinos** já aceitavam vínculo `invited` sem olhar o convite (0006): valem para o aluno sem convite (testado).
- **Testes (PGlite, Postgres 17.5):** a seção 16, nova, falha sem a migration (`create_student` não existe). Com a 0015, **396 verificações**.
- **Aplicação:** via MCP, registrada como versão `20261111175653` (arquivo local renomeado para essa versão). O texto aplicado é o do arquivo sem os comentários do cabeçalho. Conferido: `anon` sem `EXECUTE` nas duas funções novas; `authenticated` com.
- **Advisor:** sem alerta novo além do padrão já aceito (`create_student` e `send_student_invite` entram na lista de RPCs `security definer` para `authenticated`; `get_invite_preview` segue para `anon`).
- **Tipos:** regerados; `create_student` e `send_student_invite` em `database.types.ts`.

### Resultado da aplicação da 0016 (12/11/2026, issue #143)

- **O que muda:** `my_request_status()` (nova, `security definer`, `stable`, `search_path=public`, `EXECUTE` só para `authenticated`). Só leitura: chama `private.request_state` no pedido aberto do vínculo ativo e devolve `open` ou `acted`; qualquer outro caso (sem pedido, cancelado, atendido, sem vínculo) é `none`. Professor ou administrador: `forbidden`. Não devolve nada do treino agendado, que segue oculto ao aluno (regra 2).
- **Professor:** não precisou de nada novo. O pedido aberto vem de `teacher_student_list` (`has_open_request`, `request_created_at`, `phone`); o cancelado, de `training_requests` (RLS `requests_select_teacher`, que já deixava ler `status` e `canceled_at`).
- **Testes (PGlite, Postgres 17.5):** a seção 9 ganhou os estados vistos pelo aluno (sem pedido, aberto, professor já agiu sem expor o agendado, volta a aberto, atendido, sem vínculo), `forbidden` para o professor, `anon` sem `EXECUTE` e o professor lendo o pedido cancelado (outro professor não). Falha sem a migration (`my_request_status` não existe). Com a 0016, **408 verificações**.
- **Aplicação:** via MCP (`apply_migration`), registrada como versão `20261112145537` (arquivo local renomeado para essa versão), sem os comentários do cabeçalho.
- **Advisor:** sem alerta novo além do padrão já aceito (`my_request_status` entra na lista de RPCs `security definer` para `authenticated`; nenhuma nova para `anon`).
- **Tipos:** `my_request_status: { Args: never; Returns: string }` em `database.types.ts` (única diferença do gerado).

### Resultado da aplicação da 0017 (13/11/2026, issue #151)

- **Como:** via MCP (`apply_migration`), antes do merge do front. Registrada no Supabase como `20261113121930 backfill_workout_seen` (timestamp próprio, como a 0014); o arquivo do repositório segue `20261112180000_backfill_workout_seen.sql`, com o mesmo conteúdo.
- **O que muda:** `private.backfill_workout_seen()` (nova, `security definer`, `search_path=public`, sem `EXECUTE` para `public`, `anon` e `authenticated`), chamada uma vez pela própria migration. Schema e funções existentes iguais.
- **Antes:** `workout_seen` vazio; 3 alunos com conta, 5 treinos, 6 marcações. A prévia (mesma consulta, só leitura) indicou 2 treinos a marcar.
- **Depois:** 2 linhas em `workout_seen`, exatamente as da prévia (os treinos em que os alunos já marcaram ficha). O aluno com conta e sem marcação verá o pop-up uma vez, como manda a regra 170.
- **Testes (PGlite, Postgres 17.5):** aluno que marcou no ativo (sem aviso), treino novo depois da última marcação (aviso), aluno sem marcação (aviso), agendado (sem aviso até começar, aviso no dia), convite pendente ignorado, idempotência e função fora do alcance do app. **419 verificações**.
- **Advisor:** sem alerta novo (a função é do schema `private`, fora da API). Seguem só os WARN já aceitos.
- **Tipos:** sem mudança em `database.types.ts` (nada novo em `public`).

### Resultado da aplicação da 0018 (23/11/2026, issue #157)

- **O que muda:** três funções novas em `public` (`security definer`, `search_path=public`, `EXECUTE` só para `authenticated`) e quatro em `private` (`require_confirmed_student`, `link_student_by_invite`, `my_confirmed_email`, `lock_my_student_invite`), **sem `EXECUTE` para `public`, `anon` e `authenticated`**. `accept_student_invite` mantém assinatura, grants, ordem das conferências e códigos; a definição em produção foi conferida antes de trocar. `get_invite_preview`, `decline_invite` e as políticas não mudaram.
- **Quem autoriza:** o e-mail confirmado em `auth.users` (não o de `profiles`) igual ao do convite, normalizados. Convite inexistente e de outro e-mail dão o mesmo `invite_invalid`. Quem já tem professor: leitura nula, aceitar dá `switch_requires_confirmation` ou `already_linked`, recusar dá `forbidden`.
- **Cuidado:** `grant execute on all functions in schema private` numa migration futura reabriria `link_student_by_invite`, que aceita qualquer conta e convite; um teste acusa.
- **Testes (PGlite, Postgres 17.5):** escritos antes (falhavam com função inexistente). **472 verificações** (53 novas).
- **Aplicação:** via MCP (`apply_migration`), versão `20261123131955` (arquivo local renomeado), sem os comentários do cabeçalho. Conferido: `anon` sem `EXECUTE` nas três e `private.*` fora do alcance.
- **Revisão:** agente separado, sem bloqueante no banco.
- **Advisor:** só as três RPCs novas na lista já aceita de `security definer` para `authenticated` (agora 31); nenhuma nova para `anon`.
- **Tipos:** regerados; só as três funções novas em `database.types.ts`.

### Resultado da aplicação da 0020 (05/12/2026, issue #179)

- **O que muda:** a checagem de `students.archive_reason` aceita `archived_by_teacher`; as políticas `students_select_teacher` (o professor lê também o que ele arquivou), `workouts_select_student` e `completions_select_student` (o aluno não lê o treino nem as marcações do vínculo arquivado pelo professor; fichas e exercícios seguem o treino); três funções novas (`security definer`, `search_path=public`, `EXECUTE` só para `authenticated`); `teacher_student_list` (`create or replace view`, mesmas colunas na mesma ordem, `archived_at` no fim, `security_invoker` e grants mantidos). Treino, marcações, cargas, perfil, pedidos e avaliações do arquivado continuam invisíveis ao professor (as políticas exigem vínculo ativo ou convite).
- **Concorrência:** `delete_student` trava os convites do aluno antes do vínculo, na mesma ordem do aceite, para excluir e aceitar juntos não travarem um ao outro; quem chega depois recebe `student_already_active` ou `student_not_found`. `unarchive_student` transforma a violação do índice de um vínculo ativo por conta em `student_has_other_teacher`.
- **Testes (PGlite, Postgres 17.5):** seção 17, escrita antes (falhava com função inexistente). **619 verificações** (50 novas): arquivar, reativar e excluir (sem convite, pendente com e sem treino, expirado, recusado); papel errado, administrador, `anon` e professor de outro aluno; aluno que aceitou durante a confirmação; reativar com outro professor, com o mesmo professor, com a conta bloqueada e depois de virar professor; arquivado por troca de professor segue invisível; o professor não lê treino, marcações, perfil, cargas e avaliações do arquivado; o aluno arquivado não lê treino, fichas, exercícios e marcações; o link do excluído deixa de valer.
- **Revisão:** agente separado, sem bloqueante. Corrigidos antes de aplicar: ordem dos travamentos em `delete_student`, `student_already_listed`, conta bloqueada no reativar e testes que faltavam. Ficaram como pendência (seção 8 do `contexto-produto.md`): recadastro do e-mail de um arquivado e o nome dos exercícios privados ainda legível ao aluno arquivado.
- **Aplicação:** via MCP (`apply_migration`), registrada como versão `20261205142751` (arquivo local renomeado para essa versão), sem os comentários do cabeçalho. Conferido: `anon` sem `EXECUTE` nas três funções, `authenticated` com; `archived_at` é a última coluna da view; nenhum vínculo arquivado existia antes.
- **Advisor:** sem alerta novo além do padrão aceito (as três RPCs entram na lista de `security definer` para `authenticated`, agora 40; nenhuma nova para `anon`).
- **Tipos:** `archived_at` na view e as três funções em `database.types.ts` (iguais ao gerado; nada mais mudou).
- **Não testado no projeto real:** chamar as funções como professor logado (só nos testes do PGlite).

### Avaliações físicas (0019, regras 178 a 186, #170)

- **Formato das medidas** (as três funções de escrita): `[{"metrica", "valor" (número), "unidade"?, "faixa_min"?, "faixa_max"?, "escala"?}]`. `metrica` precisa estar em `avaliacao_metricas` (`metrica_invalida`); valor não numérico, repetido ou faixa invertida dão `medida_invalida`; lista vazia, `medidas_vazias`.
- **Rascunho (IA):** origem `lido`, guarda a unidade lida. Data fora de 2000 a hoje e altura fora de 50 a 250 cm ficam vazias para o aluno preencher. Valor fora da faixa plausível, unidade fora das aceitas e peso ≠ massa de gordura + massa magra (tolerância 0,5 kg, só com massa magra lida) viram **alerta na linha**, não erro: a revisão destaca o campo (Figma "Revisar com atenção").
- **Confirmar:** recebe a lista como está na revisão e a troca inteira. Valor igual ao que estava mantém a origem (`lido`/`calculado`); mudado ou novo vira `digitado`; medida que não veio é apagada; faixa e escala **com a chave ausente** ficam as do aparelho. Grava sempre a unidade padrão. Exige data (`data_exame_obrigatoria`, `data_exame_invalida`) e peso (`peso_obrigatorio`); valor fora do plausível dá `medida_invalida` e a soma que não bate, `medidas_inconsistentes`. Apaga a altura de conferência. Já confirmado: `avaliacao_ja_confirmada`; de outra conta: `avaliacao_nao_encontrada`.
- **Derivados (regra 182):** massa magra = peso − massa de gordura (2 casas) e % de água = água total (L) ÷ peso × 100 (1 casa), calculados no banco quando o exame não traz e recalculados a cada gravação; o que foi lido ou digitado não é tocado. Exame de referência (InBody de 14/09/2026): 42,2 kg e 47,3 %.
- **Limite (regra 184):** `private.configuracoes` (`avaliacoes_limite_mensal` = 5; ajuste com `update` no SQL Editor, sem deploy). O mês é o do fuso do aluno. O contador sobe numa só instrução (`insert … on conflict … where qtd < limite`), sem corrida.
- **Comparativo (regras 183 e 186):** exame sem aparelho conta como aparelho diferente (ponto em aberto). Ordem dos exames: data do exame e depois a hora da confirmação.
- **Exclusão de conta (regras 53 e 120):** `avaliacoes` e `avaliacoes_uso` pendem de `profiles` com `on delete cascade`; `delete_my_account` apaga tudo (testado).
- **Nomes em português**, diferente do resto do schema, para casar com os nomes já usados nas issues e nos prompts das fatias 2 e 3 (`confirmar_avaliacao`, `descartar_avaliacao`, `limite_mensal`).
- **Ajustes ao modelo proposto na issue:** sem coluna `tipo` (o tipo de massa muscular já está na chave: `musculo_esqueletico_kg` ou `musculo_total_kg`); com `altura_exame_cm` (o Figma mostra a altura lida na revisão) e `alerta`; catálogo em tabela, para validar as chaves por chave estrangeira e deixar a faixa plausível num lugar só; funções `reservar_leitura_avaliacao`, `criar_rascunho_avaliacao` e `cota_leitura_avaliacoes` já nesta migration, para a fatia 2 não precisar de outra.
- **Rascunho só com leitura reservada:** cada `reservar_leitura_avaliacao` vale um `criar_rascunho_avaliacao` no mês (coluna `avaliacoes_uso.rascunhos`); sem reserva, `leitura_nao_reservada`. Assim o aluno não cria rascunho ilimitado chamando a função direto, sem passar pela Edge Function.
- **Unidade estranha na confirmação:** medida lida com alerta `unidade_estranha` e confirmada com o mesmo valor dá `unidade_nao_conferida` (150 lb não vira 150 kg calado); unidade lida e aceita (ex.: gordura visceral em cm²) é mantida. Massa magra e % de água que eram `calculado` e voltam do app são ignoradas e recalculadas. Valores e faixas com até 3 casas.
- **Vínculo:** criar, reservar e confirmar exigem professor ativo (`no_teacher_link`, regra 91); descartar o rascunho e ler a cota, não.
- **Cuidado:** `grant execute on all functions in schema private` numa migration futura reabriria os helpers `private.avaliacao_*`; um teste acusa.
- **Testes (PGlite, Postgres 17.5):** escritos antes (falhavam com a tabela inexistente). **569 verificações** (97 novas): RLS (aluno só o seu; professor só confirmadas de vinculado, perde o acesso com o vínculo arquivado; outro aluno e outro professor não leem; ninguém escreve direto), funções, cálculos, limite, exame de referência e exclusão de conta.
- **Revisão:** agente separado, sem bloqueante; os dois pontos importantes (rascunho sem reserva e unidade estranha confirmada calada) foram corrigidos antes de aplicar.
- **Aplicação (30/11/2026):** o `apply_migration` do MCP voltou "declined" duas vezes, sem tela (como na 0007 e na 0012). O Vinicius rodou o arquivo no SQL Editor e a versão `20261130120000 avaliacoes_fisicas` foi inserida à mão em `supabase_migrations.schema_migrations`, sem o texto em `statements`.
- **Conferido no banco:** 30 medidas no catálogo, limite 5 em `private.configuracoes`, RLS ligada nas 4 tabelas e 5 políticas; `anon` sem `SELECT` e sem `EXECUTE`; `authenticated` sem escrita direta e sem acesso a `private.configuracoes` e aos 7 helpers `private.avaliacao_*`; coluna `rascunhos`, `confirmar_avaliacao` exigindo vínculo e a conferência de unidade presentes.
- **Advisor:** sem alerta novo de segurança além do padrão aceito: as 6 RPCs `security definer` novas entram na lista de `authenticated` (agora 37); `comparar_avaliacoes` e `serie_avaliacoes` são `security invoker`. Desempenho: `multiple_permissive_policies` em `avaliacoes` (uma política por papel, como nas outras tabelas) e `unused_index` nos dois índices novos (sem dados ainda).
- **Tipos:** `database.types.ts` com as 4 tabelas e as 8 funções novas (iguais ao gerado; nada mais mudou).

### Solicitação de novo treino retirada do app (12/11/2026, regra 169, #149)

O app deixou de usar a solicitação: sem chamadas a `request_new_workout`, `cancel_training_request` e `my_request_status`, e sem ler a coluna `has_open_request` (nem `request_created_at` e `request_cancelable`) de `teacher_student_list` nem a tabela `training_requests`. **O banco fica dormente, sem mudança**: nenhuma migration nova, nenhuma editada (0003, 0010, 0015 e 0016 ficam como estão), testes do banco e `database.types.ts` iguais. Os códigos de erro `request_already_open`, `no_open_request` e `professor_already_acted` seguem traduzidos em `src/lib/erros.ts` porque o teste das migrations exige. Se a funcionalidade for descartada de vez, remover os objetos com uma migration nova.
