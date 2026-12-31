# Arquitetura do backend Saints V2.1

## Central operacional da Saints IA (agnóstica a segmento)

A Etapa 10 adiciona a camada operacional da Saints IA para qualquer segmento (`estetica_automotiva`, workspaces sem segmento `geral` e segmentos futuros) usando as tabelas `organization_ai_tool_audits` e `organization_ai_media_assets`, criadas pela migration `20261219193000_saints_ai_operations.sql`. Ambas aplicam RLS estrita por organização e papel (`owner`, `admin`, `member`, `viewer`), impedem `DELETE` físico para `authenticated` e negam acesso a `anon`.

`src/server/modules/assistant/operations.ts` e `src/server/modules/assistant/media-provider.ts` atendem o drawer global (`AssistantQuickLauncher`), a página `/app/assistant` e as rotas privadas:

- `GET`/`POST /api/v1/organizations/[organizationId]/assistant` — carrega contexto, propostas pendentes, auditoria recente, biblioteca e cota de mídia; processa turnos em linguagem natural (`chat`), ajuda contextual (`help`) e invocação explícita de ferramentas (`tool`). Nunca aceita sobrescrita de `organization_id` no corpo.
- `POST /api/v1/organizations/[organizationId]/assistant/proposals/[proposalId]` — decide (`confirm` ou `cancel`) uma proposta `pending_confirmation` de uso único (validade de 15 minutos), revalidando sessão, organização, papel, expiração (`410 proposal_expired`) e estado (`409 proposal_already_decided`) antes de chamar os serviços reais (`writeCatalogSettings`, `createAgendaReservation`, `transitionAgendaReservation`, `advanceServiceAttendance`, `executeCommercial`, `saveBusinessProfile`).
- `GET`/`POST /api/v1/organizations/[organizationId]/assistant/media` e `PATCH /api/v1/organizations/[organizationId]/assistant/media/[assetId]` — geram fotos e vídeos com cota de 30 dias por organização (`20` fotos e `5` vídeos -> `429 media_quota_exceeded`) e permitem salvar ativos na biblioteca da organização. Sem chave configurada (`SAINTS_AI_MEDIA_PROVIDER=gemini` + `SAINTS_AI_MEDIA_API_KEY`/`GEMINI_API_KEY`), opera em modo demonstração rotulado (`simulated`) ou retorna HTTP `503` (`media_provider_unconfigured`) quando `require_provider: true` ou `SAINTS_AI_MEDIA_MODE=strict`, sem expor segredos ou stack traces.

O RBAC bloqueia `update_service_price`, `update_box` e `update_workspace_settings` para `member` (Recepção) com HTTP `403` tanto na criação da proposta quanto na confirmação, e restringe `viewer` a leitura e ajuda. O rascunho de WhatsApp (`prepare_whatsapp_draft`) gera texto editável e link `https://wa.me/...` sem envio automático. No FastAPI, `backend/app/contracts.py` e `backend/app/chat.py` aceitam o campo opcional retrocompatível `workspace_context` apenas como contexto informativo. [Relatório da Etapa 10](stages/ESTETICA_10_SAINTS_IA_REPORT.md)

## Métricas do piloto de Estética Automotiva

O painel `/app/pilot` e o CSV `/api/v1/pilot-metrics` usam a RPC `read_pilot_metrics`. A camada Next.js e as RPCs validam o operador Saints. A rotina anterior e os eventos adicionais ficam em tabelas privadas com RLS e sem acesso direto de clientes. Os agregados usam o fuso civil do estúdio e as fontes operacionais existentes.

## Operação do dia e lista de retorno manual

A operação diária do estúdio usa `organization_service_attendances` e `organization_maintenance_returns`, além das colunas `last_service_name`, `last_service_at` e `next_maintenance_on` adicionadas a `customer_assets` pela migration `20261219163000_studio_operations_returns.sql`. Cada atendimento vincula-se de forma única a uma reserva confirmada do mesmo estúdio por chave estrangeira composta, registra horários por etapa (`arrived_at`, `started_at`, `ready_at`, `delivered_at`) com restrições `CHECK` de coerência e exige `next_maintenance_on` ou `skip_maintenance_reason` preenchido ao registrar `delivered`.

As tabelas aplicam RLS somente leitura para membros de organizações `estetica_automotiva`, bloqueiam `DELETE` físico para `authenticated` e negam acesso a `anon`. As mutações passam pelas funções `security definer` `start_service_attendance`, `advance_service_attendance` e `update_maintenance_return` (`set search_path = ''`), que verificam papel (`owner`/`member`), concorrência otimista (`expected_revision` -> `40001`), progressão linear (`arrived -> in_progress -> ready -> delivered`, rejeitando saltos com `P0409`) e trava obrigatória de manutenção na entrega (`P0422`). Ao entregar, a transação conclui a reserva (`completed`), atualiza `customer_assets` e cria automaticamente o registro `pending` em `organization_maintenance_returns` quando uma data de próxima manutenção é informada.

`src/server/modules/operations/studio-today.ts` atende `/app` (tela padrão **Hoje** para `estetica_automotiva`), `/app/sales/contacts` (**Clientes e veículos** com **Lista de retorno manual**) e as rotas privadas `GET`/`POST /api/v1/organizations/[organizationId]/today`, `PATCH /api/v1/organizations/[organizationId]/today/[attendanceId]`, `GET /api/v1/organizations/[organizationId]/returns` e `PATCH /api/v1/organizations/[organizationId]/returns/[returnId]`. As respostas mapeiam `P0422` para HTTP `422` (`maintenance_date_required`) e `P0409` para HTTP `409` (`invalid_stage_transition`), com validação de origem, `Cache-Control: private, no-store` e revalidação de `/app`, `/app/agenda`, `/app/crm/contacts` e `/app/sales/contacts`. O contato pelo WhatsApp é exclusivamente manual via link `wa.me` aberto pelo usuário. [Relatório da Etapa 08](stages/ESTETICA_08_REPORT.md)

Na Sprint 5, a migration `20261227183000_studio_attendance_photo_checklist.sql` estende `organization_service_attendances` com `pre_existing_damage_notes`, `promo_consent` e `promo_consent_at`, cria a tabela `organization_service_attendance_photos` e configura o bucket privado `studio-attendance-photos` (`5 MiB`, `image/jpeg`, `image/png`, `image/webp`) com políticas por `organization_id` e bloco protegido por `to_regclass(...)` para execução em PGlite. As RPCs `security definer` `update_attendance_checklist`, `add_service_attendance_photo` (com trava `FOR UPDATE` no atendimento pai e limite de 6 fotos por etapa -> `P0422` / HTTP `422 photo_limit_reached`) e `delete_service_attendance_photo` atendem as novas rotas `PATCH /api/v1/organizations/[organizationId]/today/[attendanceId]/checklist`, `POST /api/v1/organizations/[organizationId]/today/[attendanceId]/photos` (validação de MIME + magic bytes, sanitização do nome de arquivo e limpeza do objeto em caso de falha na RPC) e `GET`/`DELETE /api/v1/organizations/[organizationId]/today/[attendanceId]/photos/[photoId]` (URL assinada curta de `300s` no modo real e tokens locais fail-closed em `SAINTS_DEMO_MODE=1`, com `Cache-Control: private, no-store` e `X-Content-Type-Options: nosniff`). Além disso, `readStudioTodayBoard` e `readStudioMaintenanceReturns` hidratam `last_service_at` para compor o rascunho inteligente manual no WhatsApp, com paridade completa em `src/server/open-studio/` (`store.ts`, `runtime.ts`, `today.ts`) e `tests/fixtures/supabase.mjs`.

## Agenda operacional por box

A agenda por box usa `organization_resource_reservations` e `organization_resource_reservation_events`, adicionadas pela migration `20261219130000_resource_reservations.sql`. A tabela mantém reservas (`reservation`) e bloqueios operacionais (`block`) com intervalo gerado `slot_range` (`tstzrange(starts_at, ends_at, '[)')`), chaves estrangeiras compostas por organização para box, cliente, veículo, serviço, orçamento vinculado e origem de remarcação, e uma restrição parcial de exclusão GiST (`btree_gist`) que impede sobreposição de horários no mesmo box para estados ativos (`pending_confirmation`, `confirmed`, `blocked`), inclusive em serviços de vários dias.

As tabelas expõem apenas leitura sob RLS para membros de organizações com segmento `estetica_automotiva`, sem exclusão física para `authenticated` e sem acesso para `anon`. As mutações passam pelas funções `security definer` `create_resource_reservation` e `transition_resource_reservation` (`set search_path = ''`), que validam associação e papel (`owner` ou `member`), exigem orçamento aprovado quando `quote_document_id` é informado (`P0422`), controlam concorrência otimista por `expected_revision` (`40001`), propagam sobreposição GiST (`23P01`) e gravam o evento de auditoria na mesma transação. Na remarcação, o registro anterior passa para `rescheduled` e um novo registro ativo aponta para ele por `rescheduled_from_id`.

`src/server/modules/agenda/reservations.ts` atende `/app/agenda` e as rotas privadas `GET`/`POST /api/v1/organizations/[organizationId]/agenda` e `GET`/`PATCH /api/v1/organizations/[organizationId]/agenda/[reservationId]`. As respostas mapeiam `23P01` para HTTP `409` (`slot_conflict`) e `P0422` para HTTP `422` (`quote_not_approved`), com verificação de origem, `Cache-Control: private, no-store` e revalidação de `/app/agenda` e `/app`. [Relatório da Etapa 07](stages/ESTETICA_07_REPORT.md)

## Orçamento do estúdio e decisão pública

O fluxo usa `commercial_documents` e `commercial_document_versions`. A migration `20261218204000_commercial_quote_decisions.sql` acrescenta a relação entre organização, contato e ativo, o estado do envio e da decisão e os itens estruturados da versão. `studio_quote_listing` consulta os mesmos documentos sob RLS, com status derivado da validade. O valor é calculado com quantidade e centavos por item. Os comandos autenticados `save_studio_quote` e `share_studio_quote` passam pela API comercial existente e pela autorização do workspace. A gravação reutiliza a operação comercial de versões e histórico.

`/o/[token]` usa a RPC pública com projeção de estúdio, veículo, itens, total, validade e estado. O token é gerado no banco e o hash fica em `saints_private.commercial_quote_links`, vinculado a uma versão. `POST /api/v1/public/quotes/[token]/decision` registra a decisão após verificar origem, corpo, token e validade. A RPC adquire o bloqueio do documento antes de transicionar o estado. A limitação combina uma janela por token no banco com um limite por processo na aplicação. A resposta pública tem `noindex`, `no-referrer` e `no-store`.

## Catálogo de serviços e recursos agendáveis

`src/server/modules/organizations/catalog.ts` atende o workspace a partir da sessão Supabase e revalida o vínculo com a organização. `GET` e `POST` em `/api/v1/organizations/[organizationId]/settings/catalog` listam e alteram os cadastros para o Dono. A gravação valida origem, dados e revisão. A composição da Agenda e dos formulários comerciais usa a leitura operacional dos registros ativos.

`20261218202500_organization_catalog.sql` adiciona `organization_service_catalog` e `organization_schedulable_resources`, com `organization_id`, unicidade de nome por organização e chave composta para vínculos futuros. O banco permite escrita ao Dono e restringe a leitura operacional ao próprio estúdio. Recepção vê apenas registros ativos. A desativação conserva a identidade do cadastro. Os documentos existentes continuam usando as versões do domínio comercial com valores em centavos. As reservas por recurso ficam para a etapa da Agenda.

## Clientes e ativos de Estética Automotiva

O CRM mantém `commercial_contacts` como cadastro canônico. `customer_assets` representa ativos de clientes, com `vehicle` como primeiro tipo. A chave estrangeira composta por organização e contato garante que ambos pertençam ao mesmo workspace. A placa é o identificador normalizado do veículo e é única por organização e tipo.

O contrato comercial reutiliza `PUT /api/v1/organizations/{org}/commercial` para a busca e o detalhe de contatos e `POST` na mesma rota para `link_vehicle`. A busca usa nome por prefixo de palavra, telefone com separadores removidos e placa normalizada. A RPC é invocadora e submetida à RLS. O cliente envia o termo no corpo e as respostas são privadas. [Relatório da Etapa 04](stages/ESTETICA_04_REPORT.md)

## Acesso ao workspace de Estética Automotiva

O cadastro sem confirmação cria a sessão e provisiona `personal_workspaces` para o próprio usuário autenticado, usando a política RLS existente. O trigger `workspace_organization_sync` cria organização e vínculo `owner`; o padrão de `organizations.segment` definido por `20261219190000_automotive_workspace_default.sql` identifica o novo estúdio. O login provisiona o espaço apenas se a conta ainda não o tiver. A migration `20261231120000_automotive_self_serve.sql` atribui o segmento aos espaços anteriores que possuem vínculo de Dono correspondente, sem criar vínculos novos. As 30 migrations posteriores a `20261128153000_crm_pilot_workflow.sql` foram aplicadas ao projeto Supabase Saints com autorização do fundador.

`organizations.segment` define a navegação do estúdio independentemente de `plan`. Dono e Recepção são a apresentação de `owner` e `member` no vínculo atribuído à organização. A remoção do vínculo ativo revoga as operações protegidas pela RLS na próxima requisição. O histórico fica em `saints_private.organization_access_events`.

O Next.js usa a sessão Supabase da conta nas rotas `/api/v1/organizations/{org}/settings/team`, `/api/v1/organizations/invitations/accept` e `/api/v1/organizations/{org}/studio-access`. As RPCs verificam os papéis no PostgreSQL e mantêm as alterações e eventos na mesma transação. A equipe Saints usa uma lista de operadores mantida no banco. A consulta de suporte devolve os metadados do estúdio após registrar motivo, ator e horário. [Relatório da Etapa 03](stages/ESTETICA_03_REPORT.md)

Na 06.1, `/api/v1/organizations/{org}/workspace` usa os mesmos controles de identidade e associação. POST faz busca com termo JSON no corpo, PATCH altera preferências, workspace ativo ou leitura de notificações. A migration registra preferências com revisão e projeta eventos reais de retorno em notificações individuais na mesma transação. [Decisões da 06.1](DECISIONS.md)

## Inferência e chat

O Next.js continua responsável pelas rotas, pela sessão e pelos módulos do produto. No ambiente local e na prévia HTTPS autorizada, encaminha a sessão autenticada ao FastAPI de loopback por uma rota de mesma origem. O serviço Python valida a sessão novamente e usa o SDK oficial do Gemini para inferência. O ambiente local pode receber streaming. A prévia consulta o progresso e recebe os trechos reais em respostas JSON curtas para funcionar atrás do túnel temporário. A fila do processo limita a quantidade de respostas temporárias, isola por usuário e expira o conteúdo após 90 segundos. As ações do chat usam os serviços do CRM com seleção e confirmação humanas. O [guia da Saints IA](SAINTS_AI.md) descreve os contratos e a privacidade.

## Atendimento e transbordo humano

A fila de `/app/support` é privada e mantém a conversa vinculada à organização. No Essencial, **Hoje** dá acesso a Atendimento. No Pro, o módulo fica no menu. Os exemplos de `/demo/support` continuam na demonstração.

Pedido de chave Pix para pagamento e confirmação de agendamento sinalizam lead quente. O pedido explícito de atendente tem precedência como motivo de transbordo e preserva a marca de lead quente se houver intenção de compra. Dúvidas fora do escopo são classificadas pelo mesmo fluxo FastAPI e Gemini que lê o perfil comercial da empresa. A classificação usa uma resposta estruturada e limites próprios. Indisponibilidade da classificação encaminha a conversa para revisão humana.

A migration incremental mantém conversas, mensagens e episódios de transbordo com RLS. O ingresso tem uma chave idempotente. O banco grava a pausa e a pendência em uma transação, serializa turnos da IA por conversa e valida o controle e a revisão antes de aceitar uma resposta. Mensagens recebidas durante a pausa ficam no histórico. A devolução permite respostas para novas mensagens elegíveis. A primeira atribuição registra o tempo de espera do episódio usando o relógio do banco.

O aviso interno é destinado inicialmente ao proprietário da organização. A reserva persistida limita a tentativa a uma por episódio. Falha ou entrega incerta fica visível na fila, que continua disponível à equipe. Os avisos de Atendimento têm seu próprio registro e não são eventos de retorno do CRM.

Para habilitar o ingresso de teste, configure `SAINTS_SUPPORT_SIMULATION=1` em Next.js e FastAPI, com a aplicação e o Supabase em loopback e `SITE_ENVIRONMENT=local` no Next.js. A chave `SAINTS_SUPPORT_LOCAL_SERVICE_KEY` pertence ao Supabase local e fica restrita ao processo servidor. Use perfis e mensagens fictícios. O painel rotula o transporte simulado. Atendimento de canal externo depende de integração autorizada.

`pnpm test:support` exercita a interface, as RPCs da migration em PostgreSQL embarcado e o gateway local do FastAPI. O teste usa as portas 3282 a 3284, com modelo e autenticação simulados.

### Respostas rápidas

A migration `20261214180000_support_quick_replies.sql` adiciona chave Pix, localização e agendamento ao perfil comercial. O formulário e o servidor validam limites e formatos. As políticas existentes dão leitura a membros e edição a proprietários e administradores. Enquanto o ambiente tiver o esquema anterior, Minha Empresa mantém a edição dos campos existentes e sinaliza que os novos campos aguardam a atualização do banco. [Especificação das chaves Pix](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/API-DICT.html)

Ao selecionar um atalho, `POST /api/v1/organizations/{org}/support/quick-reply` valida a origem, a sessão, a organização, o responsável e a revisão da conversa. O servidor consulta de novo o perfil salvo e devolve o texto ao campo editável. A interface conserva o rascunho anterior e exige a confirmação pelo botão de envio existente. A entrega usa o transporte de Atendimento simulado.

A RPC de uso revalida a atribuição no banco e grava a primeira seleção de cada tipo por episódio. O indicador divide o número de episódios assumidos com pelo menos um uso pelo total de episódios assumidos da organização no período. O registro guarda apenas os identificadores, o tipo e a data. A gravação da mensagem tem um fluxo próprio.

## Testar minha IA

Em **Minha Empresa**, proprietários e administradores podem fazer perguntas de teste sobre o perfil comercial salvo. A conversa fica na memória da aba e é descartada ao limpar o painel ou trocar de organização. Cada pergunta é processada separadamente, com os dados persistidos no momento da consulta.

O `POST /api/v1/organizations/{org}/ai-simulator` valida origem, sessão e permissão. O FastAPI revalida a sessão e a função na organização e lê `organization_business_profiles` com a política RLS da conta. A rota usa o adaptador de inferência existente em modo de simulação, com instruções de atendimento e limites de consumo próprios. O resultado volta ao navegador como texto. O fluxo usa o perfil como dados e não chama rotinas de conversas reais, CRM, envio, alertas ou indicadores comerciais.

A migration `20261213160000_ai_simulator_adoption.sql` registra em uma tabela privada a primeira alteração no perfil e o primeiro uso bem-sucedido do simulador após esse salvamento. A proporção acumulada usa o número de organizações que alcançaram os dois marcos dividido pelo número de organizações que salvaram. Alterações idênticas e usos repetidos não geram novas contagens. A telemetria guarda apenas a organização e as datas. Em ambientes que já têm o perfil comercial, o módulo pode simular antes da migration de telemetria. A coleta começa após aplicar essa migration.

## Monitor de conexão do WhatsApp

O cabeçalho privado consulta `GET /api/v1/organizations/{org}/connection-monitor` a cada 30 segundos enquanto a aba está visível. A API valida a associação à organização, lê o estado com RLS e retorna `status`, `checkedAt` e `simulated` com cache privado desabilitado. Falta de registro, falha de leitura ou verificação com pelo menos dois minutos resulta em **Status a confirmar**. Na falha de leitura, o cabeçalho mantém o horário da última verificação conhecida. A consulta é somente leitura.

O processo de verificação roda fora do Next.js e recebe os adaptadores de WhatsApp e de e-mail. A migration `20261212210000_connection_monitor.sql` mantém o estado público com leitura restrita a membros e o histórico na área privada do banco. As RPCs do processo reservam a tentativa de alerta antes do envio. Dez minutos contínuos de desconexão habilitam a reserva. Falha ou intervalo maior que dois minutos reinicia a contagem e preserva o incidente. Resultado incerto ou interrupção após reservar exigem tratamento operacional e dispensam reenvio automático.

A retomada exige confirmar a conexão e receber a resposta correlacionada de uma mensagem sintética. Uma resposta atrasada fica inválida se outra verificação já mudou o estado. O banco registra a duração em segundos entre a primeira queda detectada e a retomada validada.

### Executar a simulação

1. Em um Supabase **local** com a migration aplicada, crie um workspace fictício e obtenha seu ID em `/api/v1/organizations` na sessão desse workspace.
2. No processo do monitor, configure `SAINTS_CONNECTION_LOCAL_URL` com o endereço HTTP de loopback do Supabase e `SAINTS_CONNECTION_LOCAL_SERVICE_KEY` com a chave de serviço **local**. Guarde a chave fora do histórico do terminal e do código. O processo recusa endereços externos e redirecionamentos.
3. Execute a simulação como abaixo. Aguarde dez minutos de queda para observar o alerta fictício. Interrompa o processo e reinicie com `--status connected --once` para conferir a reconexão e gravar a duração com uma resposta simulada. Use `--status unknown --once` para validar o estado inconclusivo. Para percorrer a sequência com relógio de teste e resposta do FastAPI local, execute `pnpm test:gemini connection-monitor-ai.spec.ts`.

```text
pnpm monitor:connection --simulate --organization <UUID_DO_WORKSPACE> --status disconnected
```

WhatsApp e e-mail reais dependem de autorização e configuração de um provedor. Para o envio real, o responsável é o membro `owner` da organização e o endereço deve ser resolvido apenas no servidor. O fluxo atual orienta a reconexão no painel do provedor. A opção de QR depende de um adaptador com geração do código e confirmação de sessão.

## CRM piloto

A migration de acompanhamento adiciona o desfecho da negociação, histórico de retornos e oferta vinculada. `record_crm_follow_up` usa um invólucro público invocador e uma função privada com privilégios restritos. A função valida a associação e o papel pelo identificador da sessão, bloqueia a linha para escrita concorrente, confere a revisão e grava o evento junto da atualização. Repetir o mesmo identificador de evento com a mesma ação devolve o resultado já confirmado. A agenda considera negociações abertas, conforme o fuso da organização.

A oferta tem uma versão salva por oportunidade. A assistente prepara localmente a estrutura e usa apenas uma oportunidade permitida pela sessão. Valores, itens e condições são preenchidos e revisados pela pessoa antes da gravação. A oferta pode ser aberta no CRM. As ofertas e o histórico usam RLS e a mesma chave composta de organização, modelo e oportunidade.

`crm_opportunities` vincula cada oportunidade à organização e ao CRM por chave estrangeira composta. Guarda título, contato, etapa, próximo retorno e revisão. A etapa precisa existir no modelo ao gravar. Se uma etapa for removida posteriormente, a oportunidade continua visível e a próxima edição pede uma etapa válida. A exclusão confirmada do modelo remove as oportunidades associadas.

A leitura exige associação à organização. A gravação exige papel owner, admin ou member e valida a revisão na edição. As ações do formulário usam o serviço do módulo e atualizam o painel e o modelo. A agenda consulta até 20 pedidos abertos por categoria e organização. Os próximos sete dias incluem amanhã até o sétimo dia de calendário seguinte. O modelo mostra as 100 oportunidades atualizadas mais recentemente e pode carregar diretamente a oportunidade indicada pelo painel. A data de retorno é civil. A classificação usa `organizations.time_zone`, com valor inicial `America/Sao_Paulo`.

O atalho de cadastro seleciona um espaço editável e reutiliza um modelo existente, com preferência pelo segmento Serviços. Na ausência de modelos, usa o template de serviços e o nome inicial **Meus orçamentos**. A restrição de nome do banco resolve a concorrência. Ao receber conflito, o serviço relê e reutiliza o modelo já gravado. Nenhuma migration adicional é necessária para esse percurso.

### Totais no Kanban

O valor editado pela equipe usa `amount_cents`. A migration `20261214193000_commercial_deal_totals.sql` adiciona `amount_confirmed_cents` como o valor confirmado manualmente. Os registros existentes começam sem confirmação. Alterar o valor por outro fluxo, mover a negociação para fora de uma etapa fechada ou reabrir uma negociação ganha invalida a confirmação quando aplicável. Zero é um valor válido e pode ser confirmado.

O comando `set_deal_amount` reutiliza a verificação de associação, a RLS e a gravação com revisão. A função invocadora `commercial_deal_totals` agrupa por etapa e desfecho e aplica os filtros da listagem antes da paginação. No quadro, o total estimado soma as negociações em orçamento e o total confirmado soma os fechamentos com confirmação manual. O indicador divide os fechamentos confirmados por todos os fechamentos dos filtros atuais. Essas informações servem ao acompanhamento comercial.

### Motor de Avaliações no Google

A migration `20261216150000_google_reviews_engine.sql` adiciona o link oficial de avaliação (`google_review_url`), ativação, intervalo mínimo em dias e controle de envio automático ao perfil da empresa (`organization_business_profiles`), além das tabelas `google_review_opt_outs`, `google_review_invites`, `google_review_private_feedback` e `google_review_snapshots` com RLS por organização.

O servidor e o banco aceitam apenas URLs HTTPS oficiais (`https://g.page/r/.../review` e `https://search.google.com/local/writereview?placeid=...`). A criação do convite exige negociação ganha (`outcome = 'won'`), usa chave de idempotência e bloqueio por negociação e por contato para impedir duplicidade e respeitar o intervalo mínimo. A elegibilidade é idêntica para todos os atendimentos concluídos, sem filtro por nota ou feedback privado.

O envio usa adaptador desacoplado (`manual` e `simulated` em loopback local); o envio automático no encerramento permanece desativado até existir canal externo homologado. O redirecionamento público `GET /r/{token}` e a página paralela `/r/{token}/feedback` aplicam rate limit, cabeçalhos `noindex` e `no-store`, validam o destino contra a URL allowlisted da organização e registram cliques e feedback privado sem cookies nem identificadores persistentes.

## Decisões arquiteturais

| ADR | Decisão | Consequência |
| --- | --- | --- |
| 001 | Monólito modular com Next.js, TypeScript e PostgreSQL | Rotas HTTP e páginas privadas chamam os mesmos serviços em `src/server/modules`. O contrato HTTP fica em `src/server/core`. |
| 002 | Organização provisionada junto ao workspace existente | A migration preenche os registros anteriores. O onboarding e o nome do workspace permanecem compatíveis. Associação validada no servidor e no banco. |
| 003 | Configuração de CRM versionada por organização | Postgres impõe unicidade de nome na organização. A revisão impede sobrescrita por uma edição desatualizada. O conteúdo de exemplo continua no módulo demonstrativo. |
| 004 | Base local para a Saints AI e execução local de simulações | A demonstração funciona em loopback sem serviços de IA. O workspace protege a API da assistente com sessão e limite por conta. |

## Conta, esquema e autorização

Supabase Auth valida a identidade por `getUser()`. Os cookies da aplicação são `HttpOnly`, `SameSite=Lax` e `Secure` em HTTPS. O servidor usa a chave publicável e o contexto da sessão. PF e PJ definem o perfil exibido. A associação à organização determina as permissões.

| Tabela | Chave e escopo |
| --- | --- |
| `personal_workspaces` | Um por conta. O proprietário controla a criação e edição. |
| `workspace_feedback` | Registros do proprietário de um workspace existente. Leitura operacional reservada à administração do banco. |
| `organizations` | UUID, origem única no workspace e leitura restrita às associações da conta. |
| `organization_members` | Chave composta `organization_id,user_id`. A conta consulta as próprias associações. O provisionamento inicial ocorre por função interna da migration. |
| `crm_configurations` | UUID, organização imutável, nome, configuração, revisão e timestamps. Índices de nome e ordenação por organização. |

| Papel na organização | Ler modelos | Criar e editar | Excluir |
| --- | --- | --- | --- |
| `owner`, `admin` | Sim | Sim | Sim |
| `member` | Sim | Sim | |
| `viewer` | Sim | | |

O onboarding cria o papel `owner` dentro da transação do workspace. O schema suporta os demais papéis. A gestão de membros não tem interface nem endpoint nesta etapa. As migrations são incrementais e ficam em [supabase/migrations](../supabase/migrations/).

## Contrato HTTP

| Método e caminho | Resultado em `data` | Consumidor |
| --- | --- | --- |
| `GET /api/v1/organizations` | Associações da conta com `id`, `name` e `role` | Integração de conta |
| `GET /api/v1/organizations/{org}/crm?page=1` | `{models,hasMore}`, até 20 por página | Catálogo e integração |
| `POST /api/v1/organizations/{org}/crm` | Modelo persistido, status 201 | Criador de CRM |
| `PATCH /api/v1/organizations/{org}/crm/{id}` | Modelo com nova revisão | Configurações do modelo |
| `DELETE /api/v1/organizations/{org}/crm/{id}` | Identificador excluído | Confirmação no modelo |
| `POST /api/v1/assistant/chat` | `{answer,next?}` para `{question}` de até 500 caracteres. O campo opcional aponta para orçamento, agenda ou proposta. | Saints IA privada |

As mutações exigem JSON e a origem configurada em `SITE_URL`. Os limites são 12 KiB no CRM, 256 bytes na exclusão e 4 KiB na assistente. A edição recebe `{configuration,revision}` e a exclusão recebe `{revision}`. A revisão retornada pela API deve acompanhar a próxima gravação.

As respostas privadas usam `Cache-Control: private, no-store` e `X-Request-Id`. Falhas retornam `{error:{code,message,requestId}}`. Os códigos HTTP abrangem 400 para dados inválidos, 401 para conta sem sessão, 403 para origem ou permissão, 404 para recurso fora do workspace, 409 para conflito, 413 para tamanho, 415 para mídia, 429 para limite e 503 para indisponibilidade. O limite de 12 perguntas por minuto funciona por conta em cada processo. A operação em múltiplas instâncias exigirá limite compartilhado se o volume justificar.

## Navegação

- **Pública.** `/`, `/platform`, `/solutions`, `/features`, `/how-it-works`, `/pricing`, `/help`, `/demo` e políticas. `/design-system` é a bancada visual.
- **Conta.** `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password` e `/onboarding`.
- **Workspace.** `/app`, com `assistant`, `crm`, `automations`, `support`, `sales`, `administration`, `plans`, `settings`, `feedback` e `help`. `/demo` reutiliza a composição com dados fictícios. Os submenus estão centralizados no [catálogo](../src/features/workspace/catalog.ts).
- **CRM.** `/app/crm/new`, `/app/crm/templates`, `/app/crm/saved` e `/app/crm/{id}`. O modelo tem detalhes de contatos, empresas, funil, tarefas e configurações. Links do catálogo preservam o parâmetro `organization`.

## Observabilidade, segurança e recuperação

`/healthz` verifica a execução do servidor. Os logs estruturados registram sucesso de mutações de CRM, falhas internas e respostas 403 e 429 com nível, código quando aplicável, duração e identificador da requisição. O conteúdo privado das requisições fica fora desses eventos. O fornecedor de hospedagem define retenção e acesso aos logs. Cada chamada ao Supabase tem prazo de 10 segundos.

Em incidente, o responsável pelo ambiente registra o horário e o identificador da requisição, restringe mudanças e verifica o motivo no provedor. Antes da homologação, inventarie o plano, a frequência e a retenção de backups realmente disponíveis, defina o responsável e valide a restauração em um projeto isolado de teste. Confirme registros, integridade referencial, feedback e isolamento com duas contas antes de apontar a aplicação para uma base restaurada. Parâmetros de recuperação e testes de restauração hospedada aguardam um ambiente contratado. [Backups do Supabase](https://supabase.com/docs/guides/platform/backups)

Para mudanças de esquema, mantenha o código compatível com as migrations já aplicadas e planeje correções incrementais. A reversão da aplicação restaura o build anterior. Reverter migrations que já receberam dados exige um plano específico, com cópia validada e autorização.

Use `pnpm test:db` para verificar migrations, RLS e revisões com PostgreSQL embarcado. Use `pnpm test:auth` para a combinação de navegador, servidor e provedor simulado. A verificação real de redirecionamentos, Auth, chaves, políticas e e-mail segue o roteiro de [homologação](HOMOLOGACAO.md).
