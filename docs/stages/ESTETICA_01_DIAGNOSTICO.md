# Etapa 01 · Diagnóstico da base para Estética Automotiva

Base consultada `42f8006` em 18/12/2026. Escopo aprovado para o piloto como seção da Saints geral. Diagnóstico do código e das migrations versionadas, com testes locais em PostgreSQL embarcado. Nenhuma migration foi aplicada remotamente.

## 1. Login e sessão

`src/features/account/actions.ts` usa Supabase Auth e redireciona o login para `/app`. Cadastro segue para onboarding quando há sessão. `src/lib/auth.ts` valida a identidade com `getUser`, lê cookies via SSR e redireciona usuários sem sessão para login. `src/proxy.ts` participa da renovação. A preferência de persistência controla os cookies de sessão.

`currentWorkspace` em `src/server/modules/organizations/experience.ts` valida o parâmetro `organization` contra as associações da conta. Sem parâmetro, consulta o cookie `saints-active-workspace` e escolhe o proprietário ou a primeira associação disponível como fallback. A API de workspace permite ativação explícita. `organizationAccess` revalida identidade, associação e papel no servidor. Links contextuais devem manter o ID.

## 2. Espaços privados

A migration `20261128144510_organization_core.sql` cria organizações e membros e provisiona o proprietário a partir de `personal_workspaces`. Papéis existentes owner, admin, member e viewer. Leitura da associação é restrita ao próprio usuário. O plano da organização é independente do segmento. Não foi localizado fluxo completo de convite e desativação de membros nas rotas de organizações consultadas. O índice inicial limita um proprietário por organização. Convites de avaliação Google têm outra finalidade.

## 3. CRM

`src/server/modules/crm/service.ts`, `opportunities.ts`, `workflow.ts` e `commercial.ts` concentram modelos, oportunidades, retornos e operações comerciais. `commercial_contacts` e `commercial_companies` são os cadastros canônicos. Há leads, campos personalizados validados pelo modelo de CRM, etapas, responsáveis e histórico. A busca `workspace_search` limita resultados por organização e paginação, e o serviço envia o termo em JSON. Não há entidade identificada para veículos.

## 4. Propostas e vendas

`src/app/app/sales` usa o módulo comercial. `commercial_documents` e `commercial_document_versions` guardam tipo, estado, vínculos e snapshots. O conteúdo inclui escopo, itens em texto, condições, validade, valores e desconto em centavos. A validação incremental de propostas protege gravação e aprovação. A aprovação transacional fecha a negociação e promove o contato a cliente. O PDF usa o editor existente.

`/p/[slug]` publica uma Página Expressa da empresa. `/r/[token]` direciona para avaliações Google e feedback privado. Esses caminhos não implementam decisão pública de orçamento. A aprovação comercial atual exige sessão. O piloto precisa de token individual e decisão pública vinculada à versão.

## 5. Agenda

`src/features/workspace/FollowUps.tsx` e `src/server/modules/crm/opportunities.ts` apresentam retornos por data civil no fuso da organização. Eventos de retorno têm revisão e deduplicação. Não há modelo de disponibilidade por intervalo, duração, capacidade ou reserva de box identificado. Reutilizar a navegação e a infraestrutura de organização, criando reservas de recursos com horários e prevenção de sobreposição.

## 6. Home e marketing

`src/app/page.tsx` compõe hero, recursos, como funciona, soluções e FAQ com `SiteHeader`, rodapé e tokens compartilhados. A seção de soluções lê `src/config/landing.ts`. Há páginas públicas de soluções, plataforma, funcionalidades, preços e ajuda. A rota proposta `/estetica-automotiva` deve compartilhar a estrutura da home e a navegação. O segmento entra como configuração na mesma aplicação.

## 7. FastAPI

`backend/app/main.py` configura autenticação com Supabase, limites, progresso e ciclo de vida do provedor. Os módulos Python cuidam de inferência Gemini, chat, personalização, armazenamento e simulação de atendimento e construção de CRM. O Next.js mantém sessão web, autorização e serviços comerciais. Não foi identificado serviço de reservas no FastAPI. O piloto pode manter a regra transacional no PostgreSQL e a entrada no servidor Next.js, preservando o gateway de IA.

## 8. Isolamento local

`pnpm test:db` passou com 12 testes, zero falhas. As suítes usam PGlite, papéis authenticated e anon e identidade simulada via `request.jwt.claim.sub`. Foram usados dois espaços fictícios e, em cenários relevantes, um viewer. O teste comercial verifica leitura vazia entre organizações para empresas, contatos, leads, atividades, documentos e versões. As suítes de workspace verificam busca, preferências, notificações, ofertas, eventos, modelos e oportunidades, além de tentativas de escrita e escalada de papel. O teste comercial verifica também totais, edição recusada e aprovação por papel. As suítes de Página Expressa, avaliações Google, atendimento, IA e monitor verificam isolamento nos seus próprios cenários.

| Tabelas ou domínio | Evidência disponível |
| --- | --- |
| organizations, organization_members | workspaces.test.mjs verifica leitura por organização e bloqueio de alteração de papel |
| crm_configurations, crm_opportunities, crm_offers, crm_follow_up_events | workspaces.test.mjs verifica leitura e tentativas de alteração ou inserção cruzada |
| commercial_companies, commercial_contacts, commercial_leads, commercial_activities, commercial_documents, commercial_document_versions | commercial.test.mjs verifica leitura cruzada; escrita e aprovação possuem verificações específicas de papel e escopo |
| workspace_preferences, workspace_notifications | workspaces.test.mjs verifica leitura e escrita cruzadas |
| Página Expressa, avaliações, atendimento e IA | capture.test.mjs, google-reviews.test.mjs, support-handoff.test.mjs e ai-history.test.mjs cobrem cenários específicos |
| Veículos, recursos, reservas e decisões públicas de orçamento | Tabelas ainda inexistentes, isolamento a verificar na implementação |

A execução cobre os cenários existentes. A matriz não comprova todas as operações CRUD de cada tabela. Testes exaustivos de leitura e escrita por tabela relevante permanecem como critério das etapas de persistência. Não houve acesso a dados hospedados.

## Reaproveitar / Adaptar / Criar

| Área | Reaproveitar | Adaptar | Criar |
| --- | --- | --- | --- |
| Estúdio e papéis | organizations, organization_members | segmento independente do plano | convites e desativação se ausentes |
| Clientes | commercial_contacts e companies | rótulos e busca | vínculo genérico de ativo |
| Veículos | contatos canônicos | apresentação por segmento | ativos do cliente com atributos de veículo |
| Serviços | editor comercial | catálogo configurável | catálogo compartilhado se necessário |
| Boxes | organização e permissões | rótulo de recurso | recursos agendáveis |
| Orçamento e itens | documentos e versões | itens estruturados e apresentação | extensão compatível para itens, se necessária |
| Link e decisão | padrões de token público e aprovação transacional | aprovação vinculada à versão | token e decisão de orçamento |
| Agenda e reservas | retornos e fuso da organização | navegação Hoje e Agenda | intervalos e reservas por recurso |
| Atendimento | fila existente | contexto e textos | nenhuma duplicação prevista |
| Retorno | eventos de CRM e tarefas | manutenção manual | vínculo contextual quando necessário |
| Métricas | totais comerciais e eventos | filtros por segmento | agregações de reservas quando disponíveis |

## Arquivos e esforço previstos

A divisão 02–09 abaixo é uma proposta para revisão do fundador. Os nomes finais dependem dos prompts seguintes. P significa pequeno, M médio e G grande.

| Etapa | Esforço | Alterações e criações previstas |
| --- | --- | --- |
| 02 · Configuração e marketing | M | src/config/landing.ts, src/app/page.tsx, nova rota src/app/estetica-automotiva/page.tsx, configuração de segmentos |
| 03 · Organização e equipe | G | src/server/modules/organizations/access.ts, experience.ts, configurações do workspace e migration de membros |
| 04 · Clientes e ativos | M | src/server/modules/crm/commercial.ts, src/features/commercial/Contacts.tsx, contratos e migration de ativos |
| 05 · Orçamentos | G | src/features/commercial/Documents.tsx, contracts.ts, serviço comercial e migration de itens |
| 06 · Decisão pública | G | nova rota pública de orçamento, serviço comercial e migration de tokens e decisões |
| 07 · Agenda | G | src/features/workspace/FollowUps.tsx, navegação e novo serviço de reservas com migration |
| 08 · Operação e retorno | M | src/app/app/page.tsx, componentes de atendimento e retornos existentes |
| 09 · Métricas e homologação | M | serviços comerciais, testes Playwright e PostgreSQL, documentação e relatórios |

## Migrations propostas

Nomes ilustrativos com prefixo temporal a gerar na etapa correspondente. A sequência deve preservar os registros existentes.

| Nome proposto | Estruturas e controles |
| --- | --- |
| segment_configuration | configuração por organização, segmento validado independente do plano |
| organization_invitations | convites com hash, expiração, unicidade e aceitação transacional; administração por owner |
| customer_assets | ativos com organization_id e contact_id, FK composta para contato da mesma organização |
| service_catalog | serviços por organização, preço em centavos e duração positiva |
| proposal_line_items | itens por organização e versão, quantidade positiva e valores exatos, FK composta |
| public_proposal_decisions | hash de token único, expiração, versão imutável e decisão idempotente |
| schedulable_resources | recursos por organização com nome e estado |
| resource_reservations | início e fim com fim posterior, FK composta de recurso e organização, exclusão de sobreposição para reservas ativas |
| segment_metrics | preferir consultas agregadas sobre eventos existentes antes de criar tabelas |

Todas as tabelas privadas propostas exigem RLS por associação e papel, privilégios mínimos e testes cruzados. Operações públicas devem passar por RPC restrita ao token e validar expiração, versão e transição. Nenhuma permissão pública direta nas tabelas privadas.

## Riscos e lacunas

- A lista de organizações tem limite de 50 e o contexto padrão usa fallback. Links explícitos precisam validar a organização selecionada.
- Itens atuais são texto e valor total. A migração para itens estruturados precisa preservar documentos legados e suas versões.
- Convites e administração de membros exigem implementação e controles de papéis próprios.
- O fluxo público de avaliações oferece padrões de tokens, com finalidade e permissões distintas das de orçamento.
- Agenda de retornos não garante disponibilidade de box. Reservas concorrentes exigem restrição no banco.
- A cobertura existente de RLS é por cenários. A revisão por operação e tabela do piloto permanece pendente.
- Migrations hospedadas e testes com usuários reais exigem autorização e conferência do ambiente.

## Perguntas abertas ao fundador

- Quais atributos de veículo serão obrigatórios e como tratar veículos sem placa?
- Qual a duração padrão de cada serviço e quais intervalos de preparação devem bloquear o box?
- A aprovação deve reservar um horário automaticamente ou permitir escolha posterior pela recepção?
- Qual a validade do link e a política de reabertura após recusa ou nova versão?
- A recepção pode alterar preços e cancelar reservas? Qual o procedimento de convite e desligamento?
- Quais indicadores entram no primeiro aceite e quando vence a tarefa manual de manutenção?

## Verificação

`git status -sb` e `git pull --ff-only` confirmaram a base atualizada. `pnpm test:db` passou com 12 testes. Os testes são locais com dados fictícios e identidade simulada. Nenhum arquivo de código ou migration foi alterado nesta etapa. As etapas 02–09 aguardam os respectivos prompts.
