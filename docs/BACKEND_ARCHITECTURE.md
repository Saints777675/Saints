# Arquitetura do backend Saints V2.1

Na 06.1, `/api/v1/organizations/{org}/workspace` usa os mesmos controles de identidade e associação. POST faz busca com termo JSON no corpo, PATCH altera preferências, workspace ativo ou leitura de notificações. A migration registra preferências com revisão e projeta eventos reais de retorno em notificações individuais na mesma transação. [Decisões da 06.1](DECISIONS.md)

## Inferência e chat

O Next.js continua responsável pelas rotas, pela sessão e pelos módulos do produto. No ambiente local e na prévia HTTPS autorizada, encaminha a sessão autenticada ao FastAPI de loopback por uma rota de mesma origem. O serviço Python valida a sessão novamente e usa o SDK oficial do Gemini para inferência. O ambiente local pode receber streaming. A prévia consulta o progresso e recebe os trechos reais em respostas JSON curtas para funcionar atrás do túnel temporário. A fila do processo limita a quantidade de respostas temporárias, isola por usuário e expira o conteúdo após 90 segundos. As ações do chat usam os serviços do CRM com seleção e confirmação humanas. O [guia da Saints IA](SAINTS_AI.md) descreve os contratos e a privacidade.

## CRM piloto

A migration de acompanhamento adiciona o desfecho da negociação, histórico de retornos e oferta vinculada. `record_crm_follow_up` usa um invólucro público invocador e uma função privada com privilégios restritos. A função valida a associação e o papel pelo identificador da sessão, bloqueia a linha para escrita concorrente, confere a revisão e grava o evento junto da atualização. Repetir o mesmo identificador de evento com a mesma ação devolve o resultado já confirmado. A agenda considera negociações abertas, conforme o fuso da organização.

A oferta tem uma versão salva por oportunidade. A assistente prepara localmente a estrutura e usa apenas uma oportunidade permitida pela sessão. Valores, itens e condições são preenchidos e revisados pela pessoa antes da gravação. A oferta pode ser aberta no CRM. As ofertas e o histórico usam RLS e a mesma chave composta de organização, modelo e oportunidade.

`crm_opportunities` vincula cada oportunidade à organização e ao CRM por chave estrangeira composta. Guarda título, contato, etapa, próximo retorno e revisão. A etapa precisa existir no modelo ao gravar. Se uma etapa for removida posteriormente, a oportunidade continua visível e a próxima edição pede uma etapa válida. A exclusão confirmada do modelo remove as oportunidades associadas.

A leitura exige associação à organização. A gravação exige papel owner, admin ou member e valida a revisão na edição. As ações do formulário usam o serviço do módulo e atualizam o painel e o modelo. A agenda consulta até 20 pedidos abertos por categoria e organização. Os próximos sete dias incluem amanhã até o sétimo dia de calendário seguinte. O modelo mostra as 100 oportunidades atualizadas mais recentemente e pode carregar diretamente a oportunidade indicada pelo painel. A data de retorno é civil. A classificação usa `organizations.time_zone`, com valor inicial `America/Sao_Paulo`.

O atalho de cadastro seleciona um espaço editável e reutiliza um modelo existente, com preferência pelo segmento Serviços. Na ausência de modelos, usa o template de serviços e o nome inicial **Meus orçamentos**. A restrição de nome do banco resolve a concorrência. Ao receber conflito, o serviço relê e reutiliza o modelo já gravado. Nenhuma migration adicional é necessária para esse percurso.

## Decisões arquiteturais

| ADR | Decisão | Consequência |
| --- | --- | --- |
| 001 | Monólito modular com Next.js, TypeScript e PostgreSQL | Rotas HTTP e páginas privadas chamam os mesmos serviços em `src/server/modules`. O contrato HTTP fica em `src/server/core`. |
| 002 | Organização provisionada junto ao workspace existente | A migration preenche os registros anteriores. O onboarding e o nome do workspace permanecem compatíveis. Associação validada no servidor e no banco. |
| 003 | Configuração de CRM versionada por organização | Postgres impõe unicidade de nome na organização. A revisão impede sobrescrita por uma edição desatualizada. O conteúdo de exemplo continua no módulo demonstrativo. |
| 004 | Base local para a Saints AI e execução local de simulações | A demonstração funciona em loopback sem serviços de IA. O workspace protege a API da assistente com sessão e limite por conta. |
| 005 | Prévia privada vinculada ao lead e revisada no mesmo workspace | A tabela usa chave composta por organização e lead. O módulo CRM trata o link como referência e a rota de apresentação exige revisão e associação. A [validação da prévia de prospect](PROSPECT_PREVIEW.md) descreve origem, medição e exclusão. |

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
