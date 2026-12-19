# Etapa 08 · Operação do dia: Hoje, Atendimento e Lista de retorno manual

## Entrega

- **Hoje** (`/app`) passa a ser a tela inicial padrão pós-login de workspaces com segmento `estetica_automotiva`, preservando o workspace padrão da Saints para organizações sem segmento.
- O cabeçalho exibe a data civil em português (`Operação diária · <data>`), atalhos para **Agenda** e **Novo orçamento** e quatro cartões de resumo operacional (`Veículos nos boxes`, `Em execução`, `Prontos para entrega` e `Retornos pendentes` com âncora para `#lista-retorno-manual`).
- A seção **Veículos por box** exibe os boxes ativos na ordem configurada com as reservas confirmadas do dia, placa, cliente, serviço, **descrição detalhada do serviço no dia** (`service_description`), pílula semântica com marcador + texto explícito em português e linha de progresso de quatro etapas (`Chegada -> Em execução -> Pronto -> Entregue`) com horário gravado em cada transição.
- Dono e Recepção avançam o atendimento na sequência exata (`Registrar chegada` -> `Iniciar execução` -> `Marcar pronto para entrega` -> `Registrar entrega`), enquanto `viewer` acessa em modo somente leitura e tem mutações bloqueadas no servidor (`403`) e no banco (`42501`).
- A barra **Registrar entrega e próxima manutenção** pré-preenche a data sugerida conforme a categoria do serviço (`PPF`/`película`: 180 dias, `Polimento`/`correção`: 120 dias, `Vitrificação`/`cerâmica`/`coating`: 90 dias, `Lavagem`/`selante`/`higienização`/`enceramento`: 30 dias, padrão: 90 dias), permite edição manual ou marcação de **Sem próxima manutenção prevista** com **Justificativa explícita** obrigatória. Tanto a interface (`role="alert"`) quanto o servidor (`422 maintenance_date_required`) e o banco (`P0422` + `CHECK`) bloqueiam entrega sem data nem justificativa.
- Ao concluir a entrega, o banco marca a reserva como `completed`, atualiza `customer_assets` (`last_service_name`, `last_service_at` e `next_maintenance_on`) e, quando há data de próxima manutenção, cria automaticamente a tarefa `pending` na **Lista de retorno manual**.
- **Clientes e veículos** (`/app/sales/contacts`) exibe **Último serviço** e **Próxima manutenção** em cada veículo vinculado e renderiza a **Lista de retorno manual** ao lado do cadastro (divisão em duas colunas no desktop e alternância `Clientes e veículos | Retornos (N)` em telas menores), também acessível em **Hoje**.
- Na **Lista de retorno manual**, **Contatar no WhatsApp** abre o editor inline com mensagem pré-preenchida e editável; o link manual **Abrir WhatsApp** (`https://wa.me/...`, `target="_blank"`, `rel="noopener noreferrer"`) marca a tarefa como `Contatado` sem nenhum disparo automático. **Concluir** pergunta se o contato gerou nova reserva (`Sim`/`Não`), oferece atalho para a Agenda quando positivo e persiste `generated_reservation` e observações.

## Arquivos e migration

| Área | Arquivos |
| --- | --- |
| Workspace e UI | `src/app/app/page.tsx`, `src/features/operations/StudioTodayWorkspace.tsx`, `StudioDeliveryBar.tsx`, `StudioReturnsPanel.tsx`, `src/features/commercial/CustomerVehicles.tsx`, `CommercialPage.tsx`, `CommercialWorkspace.tsx`, `src/styles/studio-today.css` |
| Contrato, serviços e API | `src/features/operations/studio-today-contract.ts`, `src/server/modules/operations/studio-today.ts`, `src/server/core/api.ts`, `src/features/commercial/customer-assets.ts`, `src/server/modules/crm/commercial.ts`, `src/app/api/v1/organizations/[organizationId]/today/route.ts`, `src/app/api/v1/organizations/[organizationId]/today/[attendanceId]/route.ts`, `src/app/api/v1/organizations/[organizationId]/returns/route.ts`, `src/app/api/v1/organizations/[organizationId]/returns/[returnId]/route.ts` |
| Banco | `supabase/migrations/20261219163000_studio_operations_returns.sql` |
| Verificações e docs | `tests/unit/studio-today-contract.test.mjs`, `supabase/tests/studio-operations-returns.test.mjs`, `tests/auth/studio-today.spec.ts`, `tests/fixtures/supabase.mjs`, `docs/BACKEND_ARCHITECTURE.md`, `docs/stages/ESTETICA_08_REPORT.md`, `CHANGELOG.md` |

A migration `20261219163000_studio_operations_returns.sql` adiciona `last_service_name`, `last_service_at` e `next_maintenance_on` em `customer_assets` e cria `organization_service_attendances` e `organization_maintenance_returns` com chaves estrangeiras compostas por organização, restrições `CHECK` garantindo timestamps coerentes por etapa e obrigatoriedade de data ou justificativa na entrega, RLS restrita a membros do estúdio (`estetica_automotiva`), bloqueio de `DELETE` físico para `authenticated` e negação total para `anon`. As RPCs `security definer` (`start_service_attendance`, `advance_service_attendance` e `update_maintenance_return`, com `set search_path = ''`) validam papel (`owner`/`member`), concorrência otimista (`expected_revision`), progressão linear (`P0409`) e regra de próxima manutenção (`P0422`).

## Verificação local

| Comando | Resultado |
| --- | --- |
| `pnpm.cmd typecheck` | Passou com saída `0`. |
| `pnpm.cmd lint` | Passou com saída `0` (`eslint src tests`). |
| `pnpm.cmd build` | Build de produção Next.js 16.4.6 compilado com saída `0` (32 páginas estáticas + rotas `/api/v1/organizations/[organizationId]/today*` e `/returns*`). |
| `pnpm.cmd test:unit` | 47 testes passaram, 0 falharam (inclui 4 novos testes em `tests/unit/studio-today-contract.test.mjs` cobrindo `suggestNextMaintenanceDate`/`suggestNextMaintenanceDays`, `buildManualReturnWhatsAppUrl`, `defaultReturnWhatsAppMessage`, `classifyReturnDue`, formatação pt-BR, `todayUrl` e esquemas Zod). |
| `pnpm.cmd test:db` | 18 testes passaram em PostgreSQL embarcado (`PGlite` com `btree_gist`), incluindo `supabase/tests/studio-operations-returns.test.mjs` (ciclo completo com timestamps, bloqueio `P0422` na entrega sem data/justificativa, entrega com justificativa explícita, atualização de `customer_assets`, conclusão de retorno com `generated_reservation`, isolamento Studio A/B, `viewer`, sem segmento, `anon` e bloqueio de `DELETE`). |
| `pnpm.cmd test:auth studio-today.spec.ts agenda.spec.ts customer-assets.spec.ts studio-quotes.spec.ts` | 4 cenários passaram com Supabase simulado (`studio-today.spec.ts` validou reservas confirmadas em `/app` com `service_description`, ciclo completo `Chegada -> Em execução -> Pronto para entrega -> Entregue` com 4 horários renderizados, bloqueio de entrega na UI e via API `422 maintenance_date_required`, entrega com próxima manutenção criando retorno manual e entrega com justificativa explícita, atualização de `Último serviço` e `Próxima manutenção` em `Clientes e veículos`, fluxo manual de WhatsApp editável com interceptação de `wa.me` confirmando zero envio automático, conclusão com `generated_reservation = true` persistida após reload, isolamento `404` entre estúdios, `viewer` somente leitura com `403` em mutações, preservação de `/app` sem segmento, navegação por teclado, 0 violações Axe e responsividade `1440×900` e `390×844` com alvos `>= 44 px`). |
| `pnpm.cmd test` | 64 cenários públicos passaram em Chrome, Edge, Firefox e WebKit. |
| `git diff --check` | Passou sem erros de formatação ou espaços residuais. |

## Interface, contraste e revisão Apple Design

As telas renderizadas foram comparadas visualmente às referências oficiais `03_area_logada_hoje_boxes.jpg` (`1440×900` e `390×844`) e `07_area_logada_clientes_veiculos_retorno.png` (`1440×900`), seguindo `src/styles/palette.json` e as diretrizes da skill `apple-design`:

- **Hierarquia e adaptabilidade** (`layout.md › Visual hierarchy`, `layout.md › Adaptability`): `Hoje` mantém cabeçalho objetivo, quatro KPIs tabulares, cartões de boxes em grade fluida no desktop e empilhamento em coluna única a `390 px`, barra de entrega destacada abaixo dos boxes e lista de retorno manual logo em seguida. Em `Clientes e veículos`, o painel `Lista de retorno manual` aparece ao lado do cadastro no desktop e alternável em `390 px` sem rolagem horizontal.
- **Acessibilidade e estados** (`accessibility.md › Vision`, `accessibility.md › Mobility`): nenhum estado depende apenas de cor — todas as pílulas combinam ponto/ícone semântico e rótulo explícito em português (`Confirmado (aguardando chegada)`, `Chegada registrada`, `Em execução`, `Pronto para entrega`, `Entregue`, `Box livre`, `Pendente`, `Contatado`, `Concluído`). Alvos de toque em `390 px` mediram `>= 44 px` nos botões de etapa, barra de entrega, campo de data e filtros de retorno, e o auditor Axe registrou **0 violações** em todas as vistas.
- **Botões e copy pt-BR** (`buttons.md › Style`, `pt-br-copy.md` — capitalização em sentence case e rótulos sugeridos iniciados por verbo): ação primária única por contexto (`Novo orçamento` no cabeçalho, `Registrar entrega` no box pronto, `Concluir entrega e salvar retorno manual` na barra de entrega, `Contatar no WhatsApp` no primeiro retorno aberto) e aviso explícito de envio manual sem automação.
- **Contraste WCAG 2.x computado** via `.agents/skills/apple-design/scripts/contrast.mjs` sobre `src/styles/palette.json` (`dark-mode.md › Dark Mode colors` — mínimo `4.5:1`):

| Par (texto / superfície) | Razão computada | Critério |
| --- | --- | --- |
| `#F5F5F5` (`--primary`) sobre `#08090B` / `#0D0E10` / `#111214` / `#17181B` | `18.27:1` / `17.71:1` / `17.19:1` / `16.28:1` | OK (`>= 4.5:1`) |
| `#A3A3AA` (`--secondary`) sobre `#08090B` / `#0D0E10` / `#111214` / `#17181B` | `7.95:1` / `7.70:1` / `7.48:1` / `7.08:1` | OK (`>= 4.5:1`) |
| `#A3A3AA` (pílula `Confirmado`) sobre `rgba(163,163,170,0.08)` em `#0D0E10` | `6.95:1` | OK (`>= 4.5:1`) |
| `#9EC5F8` (pílula `Chegada registrada`) sobre `rgba(158,197,248,0.1)` em `#0D0E10` | `9.16:1` | OK (`>= 4.5:1`) |
| `#E8C98A` (pílula `Em execução` / prazo próximo) sobre `rgba(232,201,138,0.1)` em `#0D0E10` | `10.10:1` | OK (`>= 4.5:1`) |
| `#8FCCA7` (`Pronto` / `Entregue` / `Próxima manutenção`) sobre `#0D0E10` e pílula `rgba(143,204,167,0.1)` | `10.45:1` / `8.87:1` | OK (`>= 4.5:1`) |
| `#8FCCA7` (resumo de entrega) sobre `rgba(143,204,167,0.08)` em `#111214` | `8.85:1` | OK (`>= 4.5:1`) |
| `#FFB8B3` (pílula `Atrasado` / alerta) sobre `rgba(255,184,179,0.1)` em `#0D0E10` | `9.84:1` | OK (`>= 4.5:1`) |
| `#000000` sobre `#FFFFFF` (botão primário) | `21.00:1` | OK (`>= 4.5:1`) |

## Ajustes encontrados na verificação

- Corrigido o regex de `suggestNextMaintenanceDays` em `src/features/operations/studio-today-contract.ts` (`/vitrific|\bceram|\bcoating/`) para evitar que `enceramento` coincidisse com `ceram` e sugerisse 90 dias em vez de 30 dias.
- Alinhado `summary.vehiclesInBoxes` em `src/server/modules/operations/studio-today.ts` com o cliente (`StudioTodayWorkspace.tsx`) para excluir atendimentos já `delivered`, garantindo consistência do KPI após recarregamento da página.

## Pendências

- A migration `20261219163000_studio_operations_returns.sql` foi validada localmente em PostgreSQL embarcado (`PGlite` com `btree_gist`) e aguarda autorização explícita para aplicação em ambiente remoto/hospedado.
- Os dados exercitados nas capturas e na prévia local são fictícios; o contato de retorno permanece estritamente manual via link `wa.me` aberto pelo usuário.
