# Etapa 05 · Cadastros do estúdio

## Entrega

**Configurações** exibe o segmento ativo e reúne **Serviços e preços base**, **Boxes disponíveis** e **Equipe e permissões** no workspace existente. O Dono pode criar, editar, desativar e reativar cadastros. A Recepção consulta os serviços ativos nos formulários comerciais e os boxes ativos na Agenda. O botão e o menu de Configurações seguem as permissões da Etapa 03.

Serviços têm nome, duração em horas ou dias e preço base em centavos. A duração aceita frações com até duas casas decimais. Boxes têm nome, descrição de uso e ordem de exibição. Os nomes são únicos dentro do catálogo de cada estúdio, independentemente de caixa. A gravação verifica a revisão para detectar edições concorrentes.

O catálogo preenche valores editáveis no fluxo existente. No editor de orçamento ou proposta, ele preenche o nome do item e o valor base. As versões salvas preservam o valor e a descrição no momento da gravação. A Agenda lista os recursos ativos e identifica a reserva por box como parte do piloto em etapa posterior.

## Interface

As duas variantes locais de Apple Design orientaram a hierarquia, as listas agrupadas e os formulários sob demanda (`layout.md › Visual hierarchy`, `settings.md › General settings` e `entering-data.md › Best practices`). No computador, a composição segue o menu lateral da Saints. Em largura estreita, as ações das linhas passam para uma segunda faixa e mantêm a ordem de teclado. Os estados são indicados por texto e os formulários recebem foco ao abrir. As superfícies, tipografia Geist, controles e tokens vêm do design system da Saints.

O contraste calculado dos tokens de texto sobre as superfícies usadas foi de 17,19:1 para `primary` sobre `surface`, 7,48:1 para `secondary` sobre `surface`, 7,95:1 para `secondary` sobre `bg`, 12,10:1 para `error` sobre `bg`, 16,28:1 para `primary` sobre `elevated` e 18,27:1 para `bg` sobre `primary`.

## Arquivos e migration

| Área | Arquivos |
| --- | --- |
| Configurações e Agenda | `src/features/workspace/Settings.tsx`, `StudioCatalogSettings.tsx`, `FollowUps.tsx`, `src/app/app/page.tsx`, `src/config/segments.ts`, `src/styles/workspace.css` |
| Operação comercial | `src/features/workspace/StudioServicePicker.tsx`, `src/features/commercial/CommercialWorkspace.tsx`, `Deals.tsx`, `Documents.tsx`, `src/features/crm/SavedCrm.tsx`, `OpportunityBoard.tsx` |
| Contrato e servidor | `src/features/workspace/catalog-contract.ts`, `src/server/modules/organizations/catalog.ts`, `src/server/modules/crm/commercial.ts`, `src/server/core/api.ts`, `src/app/api/v1/organizations/[organizationId]/settings/catalog/route.ts` |
| Banco | `supabase/migrations/20261218202500_organization_catalog.sql` |
| Testes | `supabase/tests/organization-catalog.test.mjs`, `tests/auth/organization-catalog.spec.ts`, `tests/fixtures/supabase.mjs` |
| Documentação | `CHANGELOG.md`, `docs/BACKEND_ARCHITECTURE.md`, `docs/MVP.md` |

A migration cria `organization_service_catalog` e `organization_schedulable_resources`. As duas tabelas usam chave estrangeira para organização, unicidade por organização e nome normalizado, chave única composta para vínculos futuros e índices para ordenação e situação. A RLS autoriza leitura e gravação pelo Dono do próprio estúdio, com leitura ativa para a Recepção. A permissão de exclusão física fica ausente para as sessões autenticadas. As opções da Agenda e dos Orçamentos filtram registros ativos inclusive na sessão do Dono.

## Verificação local

| Comando | Resultado |
| --- | --- |
| `git status`, `git pull --ff-only` | Cópia local atualizada. Arquivos locais preexistentes preservados. |
| `pnpm typecheck`, `pnpm lint`, `pnpm build` | Verificações concluídas. |
| `pnpm test:unit` | 38 testes passaram. |
| `pnpm test:db` | 15 testes passaram. O cenário aplica as migrations versionadas em PostgreSQL embarcado e verifica Dono, Recepção, segundo estúdio, workspace geral e acesso anônimo. Confere duração, centavos, ordem, unicidade, revisão, bloqueio de escrita e preservação dos valores de um orçamento salvo. |
| `pnpm test:auth organization-catalog.spec.ts studio-access.spec.ts customer-assets.spec.ts commercial.spec.ts commercial-context.spec.ts` | Cinco cenários passaram com o build autenticado e o Supabase simulado. O cenário novo cobre cadastro e edição por teclado, validação de duração, ordem dos boxes, desativação, seleção de ativos, orçamento salvo e isolamento das rotas entre dois estúdios. A Recepção recebe `403` nas configurações, e o Dono de outro estúdio recebe `404`. |
| `pnpm test` | 64 cenários públicos passaram em Chrome, Edge, Firefox e WebKit. |
| `git diff --cached --check`, `gitleaks git --pre-commit --staged --redact --no-banner` | Verificações do conteúdo preparado passaram. |

A inspeção renderizada abrangeu 390 e 1440 px, com foco inicial e retorno ao botão após salvar, movimento reduzido, botão de salvar com pelo menos 44 px de altura e ausência de rolagem horizontal. O axe não detectou violações na área principal de Configurações nas duas larguras. A prévia local foi aberta em Configurações do Estúdio Aurora.

## Limitações e pendências

- A captura `08_area_logada_configuracoes_dono.png` não foi localizada. O layout foi elaborado a partir dos requisitos, do design system da Saints e das duas skills Apple Design.
- A prévia local usa o Estúdio Aurora com dados fictícios e Supabase simulado. A migration foi validada no banco de teste e aguarda homologação em ambiente autorizado.
- A Agenda e os formulários comerciais consultam as opções ativas ao carregar. A atualização fica visível após recarregar uma tela já aberta em outra sessão.
- As reservas por box, os respectivos vínculos de histórico e os itens estruturados do novo orçamento pertencem às próximas etapas do piloto.
