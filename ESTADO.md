# Coach In · Estado do projeto (gerado)

Gerado em 05/12/2026, 11:43 (Brasília) a partir da `main` @ `6ae58ae` (2026-12-05 · Merge pull request #181 from viniciushp01/feat/arquivar-excluir-aluno-179). **Não edite**: é regenerado a cada push, PR, issue e fim de CI. Se a data acima for antiga demais, desconfie e diga ao Vinicius.

## Onde está cada coisa
- Repositório (fonte da verdade): https://github.com/viniciushp01/coachin · produção: https://coachin.vercel.app
- Figma: arquivo **Coach In** `IDP8M2IKanbn60dyqmzjh1` (mapa de páginas em `docs/contexto/figma-paginas.md`) · FigJam do produto `JNuuAUgUlhLvia1HZ5X3xO`
- Supabase: `coach-in-app` (ref `kfjjiajxgbsqpuskxbzb`, sa-east-1) · desenho e funções em `docs/schema-coach-in.md`
- Regras de negócio: `docs/contexto/contexto-produto.md` (grande: nunca leia inteiro; use o índice `INDICE-REGRAS.md` desta mesma branch)

## Números
- Regras: 1 a 189. **Próxima regra: 190**
- Migrations no repositório: 20 · última: `20261205142751_arquivar_excluir_aluno.sql`
- CI na main: success (CI, commit 6ae58ae) · https://github.com/viniciushp01/coachin/actions/runs/47531968556

## Plano e etapa atual (trecho vivo do WORKFLOW)
#### Plano até o piloto (decidido em 05/11/2026)

**Etapa atual: 4. Piloto**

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

## PRs abertos
Nenhum PR aberto.

## PRs mergeados recentemente
- #181 Arquivar aluno ativo e excluir aluno que não aceitou o convite (#179) · mergeado em 2026-12-05
- #180 feat(historico): abrir treino passado, fichas e carga ao fim do treino (#178) · mergeado em 2026-12-05
- #177 feat(treino): agendar novo treino a qualquer momento do treino atual (#97) · mergeado em 2026-12-02
- #175 feat(funcoes): extrair-bioimpedancia, leitura do exame por IA (fatia 2, #171) · mergeado em 2026-11-30
- #176 feat(avaliacoes): telas do aluno e do professor, sem IA (fatia 3, #172) · mergeado em 2026-11-30
- #174 ci: nome do job do banco sem contagem fixa · mergeado em 2026-11-30
- #173 Avaliações físicas · fatia 1: regras, banco, RLS e funções (#170) · mergeado em 2026-11-30
- #168 fix: app se atualiza sozinho, sem aviso e nunca no meio do treino (regra 177) · mergeado em 2026-11-26
- #167 docs: frame "Confirmar e-mail" no Figma (regra 176, #165) · mergeado em 2026-11-26
- #166 fix: link de confirmação só confirma ao toque em "Confirmar e-mail" (regra 176, #165) · mergeado em 2026-11-26

## Issues abertas
**ready-for-agent** (2)
- #171 Avaliações físicas · fatia 2: Edge Function de leitura por IA
- #153 Setas para navegar entre semanas na home do aluno

**sem rótulo de triagem** (2)
- #169 Avaliações físicas (bioimpedância): envio, leitura por IA e comparativo
- #161 Home do aluno não vira o dia com o app aberto

## Pontos em aberto do produto (trecho vivo do contexto-produto)
Nenhum ponto de produto bloqueando o MVP no momento.

Pendências menores (não são regras ainda):
- **Arquivar e excluir aluno (regra 189), a decidir:** (1) excluir o aluno arquivado (hoje não dá; ponto em aberto da issue #179); (2) o professor pode cadastrar de novo o e-mail de um aluno arquivado; se a pessoa aceitar o novo convite, o cadastro arquivado fica em Arquivados e "Reativar" responde "[nome] já está na sua lista, com outro cadastro." (sugestão: avisar no cadastro e oferecer reativar); (3) o aluno arquivado ainda lê o nome dos exercícios criados pelo professor que estavam no treino (como já acontece na troca de professor).
- **Supabase Auth, antes de abrir ao público (Security Advisor de 12/11/2026, só WARN, sem erro):** (1) "validade do OTP maior que 1 hora" (`auth_otp_long_expiry`): hoje 86400 s (1 dia) por decisão dos links de confirmação e de "Esqueci a senha"; decidir se reduz ou se aceita o risco; (2) "proteção contra senhas vazadas desligada" (`auth_leaked_password_protection`): **decidido em 12/11/2026 (Vinicius): não ligar por ora**; basta a proteção básica do plano gratuito (senha mínima de 8 com letras e dígitos e confirmação de e-mail). O aviso WARN do Advisor fica aceito; reavaliar se o projeto migrar para plano pago. Nada disso bloqueia o piloto.
- **Avaliações físicas (regras 178 a 186), a decidir:** (1) por quanto tempo um rascunho sem confirmação fica guardado (hoje fica até o aluno confirmar ou descartar); (2) se o aluno pode excluir um exame confirmado (hoje não pode); (3) se digitar os valores pode entrar na fila offline (regras 38 e 116; por ora fica desabilitado sem internet); (4) aviso de aparelhos diferentes quando um dos exames não tem aparelho informado (por ora conta como diferente e mostra o aviso); (5) ~~tamanho máximo do arquivo~~ **resolvido na fatia 2 (#171):** a documentação do Supabase não traz limite de corpo para Edge Functions (só 256 MB de memória e 2 s de CPU por chamada), então o limite é nosso: **10 MB** por arquivo, conferido antes de gastar a cota (`arquivo_invalido`); a foto já chega reduzida do app (fatia 3); (6) testar Haiku no lugar de Sonnet na leitura. LGPD antes do lançamento: regra 185.
- **Solicitação de novo treino**: fora do escopo até haver demanda (regra 169). ~~Entrada permanente de "Solicitar novo treino" no Perfil do aluno (fatia 6, regra 168)~~ deixou de existir.
- **Exclusão da conta (regra 120)**: prazo e retenção legal (E25), com o jurídico (deixado para depois). Premissa a confirmar: o mesmo e-mail pode criar uma conta nova e os dados antigos não voltam (E28).
- **Jurídico**: dados de menores (regra 84), telefone (regra 108) e retenção.
- **Termos de uso e Política de privacidade (Perfil do aluno, fatia 6)**: o texto depende do jurídico. Por ora as duas linhas aparecem em "Sobre", sem seta e sem toque, até haver destino.
- **Sessão (regra 121)**: confirmar os 30 dias sem uso e o aviso de troca de senha em outros aparelhos (padrão de mercado, não validado).
- **Aluno bloqueado (regra 119)**: sem ação que dispare a tela; exigiria rever a regra 87 (o administrador não vê alunos).

Detalhes de design a confirmar (não são regras): **cardio (regra 126)**: nome do cartão, ícones por equipamento e o texto da seção "Cardio (opcional)" na edição da ficha; na home "seguindo com o mesmo treino", o rótulo "Treino concluído" no lugar de "Semana X de Y" e a barra de progresso cheia; na caixa de confirmação do aviso de dados, a cor laranja quando marcada; na lista de alunos, a lin

_(cortado; leia o arquivo completo no link da seção "Documentos")_

## Documentos
| Arquivo | Tamanho | Última alteração | Texto cru |
|---|---|---|---|
| `CLAUDE.md` | 8 KB | 2026-12-05 | https://raw.githubusercontent.com/viniciushp01/coachin/main/CLAUDE.md |
| `docs/WORKFLOW.md` | 30 KB | 2026-12-05 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/WORKFLOW.md |
| `docs/schema-coach-in.md` | 56 KB | 2026-12-05 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/schema-coach-in.md |
| `docs/adr/0001-stack.md` | 3 KB | 2026-11-26 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/adr/0001-stack.md |
| `docs/contexto/catalogo-exercicios.md` | 45 KB | 2026-11-03 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/contexto/catalogo-exercicios.md |
| `docs/contexto/contexto-produto.md` | 169 KB | 2026-12-05 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/contexto/contexto-produto.md |
| `docs/contexto/design.md` | 48 KB | 2026-12-05 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/contexto/design.md |
| `docs/contexto/figma-paginas.md` | 7 KB | 2026-12-05 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/contexto/figma-paginas.md |
| `docs/contexto/handoff-design-system.md` | 7 KB | 2026-10-28 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/contexto/handoff-design-system.md |
| `docs/contexto/prompts-lotes-3-e-4.md` | 10 KB | 2026-10-28 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/contexto/prompts-lotes-3-e-4.md |
| `docs/contexto/rodada-19-casos-de-borda.md` | 2 KB | 2026-10-28 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/contexto/rodada-19-casos-de-borda.md |
| `docs/contexto/rodada-22-casos-de-borda.md` | 2 KB | 2026-10-28 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/contexto/rodada-22-casos-de-borda.md |
| `docs/contexto/rodada-23-casos-de-borda.md` | 5 KB | 2026-10-28 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/contexto/rodada-23-casos-de-borda.md |
| `docs/contexto/rodada-24-casos-de-borda.md` | 5 KB | 2026-10-28 | https://raw.githubusercontent.com/viniciushp01/coachin/main/docs/contexto/rodada-24-casos-de-borda.md |

## Como ler sem gastar tokens
1. Achar a regra: leia `INDICE-REGRAS.md` (uma linha por regra).
2. Ler a regra: com clone ou shell, `grep -n "^NNN\. " docs/contexto/contexto-produto.md`; sem shell, busque o texto cru e peça só as regras N a M.
3. Componentes e tokens: `docs/contexto/design.md`, só a parte que o ticket cita.
