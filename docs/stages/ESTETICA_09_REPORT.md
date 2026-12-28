# Etapa 09 · Dados do piloto e validação final

O painel **Dados do piloto** fica em Configurações para a equipe Saints. O painel e o CSV usam a mesma consulta com períodos de 7 e 30 dias e filtro opcional de estúdio. Cada estúdio tem campos para a rotina anterior e os números declarados com seu período de referência.

A jornada reúne os fluxos de [clientes e veículos](ESTETICA_04_REPORT.md), [catálogo do estúdio](ESTETICA_05_REPORT.md), [orçamento e decisão pública](ESTETICA_06_REPORT.md), [Agenda de boxes](ESTETICA_07_REPORT.md) e [atendimento e retorno manual](ESTETICA_08_REPORT.md).

## Métricas e fontes

| Indicador | Fonte e regra |
| --- | --- |
| Orçamentos enviados e respondidos | Primeiro compartilhamento e decisão registrados, cada qual no período da ocorrência. |
| Tempo até decisão | Média em minutos para respostas do período. |
| Reservas criadas | Criações originais no período, sem duplicar a reserva por reagendamento. |
| Faltas | Faltas registradas entre horários decorridos no período, excluindo cancelamentos e horários substituídos por reagendamento. |
| Retornos que geraram reserva | Conclusões no período com indicação de reserva gerada, conforme registrada pela operação. |
| Dias e usuários ativos | Datas civis e autores distintos em ações de orçamento, Agenda, CRM e atendimento, com equipe Saints excluída. |

Os indicadores são agregados por organização e no fuso do estúdio. Eventos adicionais de atividade têm cobertura prospectiva a partir da migration. O histórico reaproveita autores das versões de orçamento e dos eventos da Agenda.

## Arquivos e validação

- Migration `supabase/migrations/20261219180000_pilot_metrics.sql`. Cria a rotina anterior e os eventos em esquema privado, com RLS, e restringe leitura e gravação às RPCs que validam o operador Saints.
- Painel e CSV em `src/app/app/pilot/page.tsx` e `src/app/api/v1/pilot-metrics/route.ts`. Consultas e autorização em `src/server/modules/operations/pilot-metrics.ts`.
- `node scripts/seed-pilot-local.mjs` cria Aurora e Brisa em PostgreSQL embarcado descartável, aplica as migrations locais e imprime os indicadores. O teste `supabase/tests/pilot-metrics.test.mjs` confere os números e o acesso.
- `tests/auth/studio-quotes.spec.ts` reúne orçamento, decisão pública, reserva, Agenda, atendimento e retorno nas larguras de 390 e 1440 px, com cenários de expiração, conflito e isolamento.

| Comando | Resultado |
| --- | --- |
| `pnpm typecheck`, `pnpm lint`, `pnpm build` | Passaram. O build autenticado também compilou. |
| `pnpm test:unit`, `pnpm test:db` | 47 verificações unitárias e 19 de banco passaram. O cenário de métricas foi reexecutado após a inclusão de eventos de CRM. |
| `pnpm test:auth studio-quotes.spec.ts` | Passou em 390 e 1440 px, com o Supabase simulado em portas locais alternativas. O cenário tem dados fictícios, decisão em contexto móvel sem sessão, conflito de horário e isolamento entre estúdios. |
| `pnpm test` | 64 cenários públicos passaram em Chrome, Edge, Firefox e WebKit. |
| `node scripts/seed-pilot-local.mjs` | Criou os dois estúdios no banco descartável e imprimiu os indicadores esperados. |
| `git diff --cached --check` e Gitleaks no conteúdo preparado | Passaram. |

No seed de banco, Aurora registrou 1 falta em 2 horários elegíveis em 7 dias (50%) e 1 em 3 em 30 dias (33,33%). O teste também confirmou um orçamento enviado e respondido, 60 minutos até a decisão e um retorno que gerou reserva. A prévia do painel foi aberta com Aurora e Brisa do provedor simulado.

## Checklist de homologação

- [x] Validar migrations e contagens com dados fictícios locais.
- [ ] Conferir o histórico aplicado em `supabase_migrations.schema_migrations` no ambiente de homologação (incluindo eventuais pendências anteriores: `20261212210000_connection_monitor.sql`, `20261213160000_ai_simulator_adoption.sql`, `20261216150000_capture_pages.sql` — pré-requisito SQL obrigatório antes de `studio_access` por criar `public.capture_pages` — e `20261216160000_google_reviews_engine.sql`) e obter autorização explícita do fundador para aplicar as pendências.
- [ ] Se ausentes, aplicar em ordem exata as 8 migrations pendentes do estúdio/IA: `20261218195500_studio_access.sql`, `20261218201000_customer_assets.sql`, `20261218202500_organization_catalog.sql`, `20261218204000_commercial_quote_decisions.sql`, `20261219130000_resource_reservations.sql`, `20261219163000_studio_operations_returns.sql`, `20261219180000_pilot_metrics.sql` e `20261219193000_saints_ai_operations.sql` (com `20261219190000_automotive_workspace_default.sql` posicionada cronologicamente entre `pilot_metrics` e `saints_ai_operations` para definir o segmento padrão `'estetica_automotiva'`).
- [ ] Em homologação, conferir permissões com operador e membro, comparar painel e CSV e executar a jornada com dados fictícios.
- [ ] Produção aguarda autorização separada e evidências de homologação. O seed é exclusivo do teste local.

### Estado da Sprint 2 (modularização e migrations)

- **Modularização de `src/server/open-studio/`:** `runtime.ts` (1.786 linhas) foi dividido em 7 módulos de domínio + fachada, todos `< 350` linhas e sem ciclos (`store.ts` 269, `catalog.ts` 236, `contacts.ts` 189, `quotes.ts` 260, `agenda.ts` 268, `today.ts` 317, `assistant.ts` 151 e `runtime.ts` 151 linhas), preservando os 6 exports públicos.
- **Fronteira de autenticação (`SAINTS_DEMO_MODE=1`):** o modo demo em memória ficou restrito a ambiente local/loopback com `SAINTS_DEMO_MODE=1` (*fail-closed* fora de `local` ou com `SAINTS_DEMO_MODE` ausente/`0`), restabelecendo sessão Supabase e isolamento multi-tenant em `preview`, `staging` e `production`.
- **Status das migrations:** validação executada apenas em `PGlite` local (`pnpm test:db`); nenhuma migration remota ou deploy foi executado em staging ou produção.
