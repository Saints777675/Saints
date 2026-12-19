# Etapa 07 · Agenda operacional por box

## Entrega

- **Agenda** (`/app/agenda`) abre a operação por box dentro do workspace de Estética Automotiva, preservando `organization`, `view`, `date`, `box` e `sunday=1` na URL e mantendo workspaces sem segmento inalterados.
- A visão **Dia** organiza a grade de horários (padrão `08:00–18:00`, com predefinições `07:00–20:00` e `06:00–22:00` e expansão automática para agendamentos fora da faixa) por colunas de boxes ativos, com clique direto em horários livres para abrir a janela de reserva pré-preenchida.
- A visão **Semana** exibe a semana completa (`Seg–Sáb` por padrão, com opção `Seg–Dom`) e filtro por box, mostrando reservas de um ou vários dias (`Dia 1/2`, `Dia 2/2`) e bloqueios operacionais.
- Dono e Recepção podem criar reservas por `+ Nova reserva`, por clique na grade ou pelo botão **Reservar box** em orçamentos aprovados em **Orçamentos** (pré-preenchendo cliente, veículo, serviço, duração e descrição). Também podem registrar bloqueios operacionais com motivo.
- O painel lateral de detalhes exibe veículo, placa, cliente com link de WhatsApp, serviço, **descrição detalhada do serviço no dia**, observações operacionais, duração e datas consecutivas, box alocado, status do orçamento vinculado, aviso de integridade de horários, histórico de eventos e ações de **Confirmar reserva no box**, **Remarcar**, **Editar descrição**, **Registrar falta** e **Cancelar**.
- O servidor e o banco impedem sobreposição de horários no mesmo box para estados ativos (`pending_confirmation`, `confirmed`, `blocked`), incluindo serviços de vários dias e requisições HTTP simultâneas (`409 slot_conflict`).

## Arquivos e migration

| Área | Arquivos |
| --- | --- |
| Workspace e UI | `src/app/app/agenda/page.tsx`, `src/features/agenda/AgendaWorkspace.tsx`, `AgendaDayGrid.tsx`, `AgendaWeekGrid.tsx`, `AgendaDetailPanel.tsx`, `AgendaReservationDialog.tsx`, `AgendaBlockDialog.tsx`, `src/styles/agenda.css` |
| Navegação e integração | `src/features/workspace/command-catalog.ts`, `src/config/segments.ts`, `src/features/commercial/StudioQuotes.tsx`, `src/app/app/page.tsx` |
| Contrato, serviços e API | `src/features/agenda/agenda-contract.ts`, `src/server/modules/agenda/reservations.ts`, `src/server/core/api.ts`, `src/app/api/v1/organizations/[organizationId]/agenda/route.ts`, `src/app/api/v1/organizations/[organizationId]/agenda/[reservationId]/route.ts` |
| Banco | `supabase/migrations/20261219130000_resource_reservations.sql` |
| Verificações e docs | `tests/unit/agenda-contract.test.mjs`, `supabase/tests/resource-reservations.test.mjs`, `tests/auth/agenda.spec.ts`, `tests/fixtures/supabase.mjs`, `docs/BACKEND_ARCHITECTURE.md`, `docs/stages/ESTETICA_07_REPORT.md`, `CHANGELOG.md` |

A migration habilita `btree_gist`, cria `organization_resource_reservations` (com `slot_range tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored`, chaves estrangeiras compostas por organização e exclusão parcial GiST para estados ativos) e `organization_resource_reservation_events`. As políticas RLS restringem leitura a membros do estúdio (`estetica_automotiva`), bloqueiam exclusão física para `authenticated` e negam acesso a `anon`. As RPCs `security definer` (`create_resource_reservation` e `transition_resource_reservation`, com `set search_path = ''`) validam papel (`owner`/`member`), orçamento aprovado (`P0422`), revisão otimista (`40001`) e sobreposição (`23P01`).

## Verificação local

| Comando | Resultado |
| --- | --- |
| `pnpm.cmd typecheck` | Passou com saída `0`. |
| `pnpm.cmd lint` | Passou com saída `0` (`eslint src tests`). |
| `pnpm.cmd build` | Build de produção Next.js 16.4.6 compilado com saída `0` (32 páginas estáticas + `/app/agenda` e rotas `/api/v1/organizations/[organizationId]/agenda*`). |
| `pnpm.cmd test:unit` | 43 testes passaram, 0 falharam (inclui 5 novos cenários em `tests/unit/agenda-contract.test.mjs` cobrindo `agendaWeekBounds`, rótulos `Dia X/Y`, fronteira de meia-noite/fuso, `computeReservationEndIso`, `agendaUrl` e esquemas Zod). |
| `pnpm.cmd test:db` | 17 testes passaram em PostgreSQL embarcado (`PGlite` com `btree_gist`), incluindo `supabase/tests/resource-reservations.test.mjs` (orçamento aprovado/não aprovado, reserva avulsa, bloqueio, conflito `23P01` no 2º dia, liberação ao remarcar/cancelar, bloqueio de `DELETE`, isolamento `viewer`/`anon`/sem segmento/outro estúdio). |
| `pnpm.cmd test:auth agenda.spec.ts studio-quotes.spec.ts organization-catalog.spec.ts studio-access.spec.ts` | 4 cenários passaram com Supabase simulado (`agenda.spec.ts` validou Dia/Semana, filtro por box, toggle Domingo, criação via clique na grade e `+ Nova reserva`, fluxo `Reservar box` de orçamento aprovado, bloqueio e serviço de 2 dias impedindo sobreposição, 2 POSTs HTTP simultâneos retornando `[201, 409]` com `slot_conflict`, transições do painel lateral, isolamento entre estúdios com `404`, preservação do workspace sem segmento, Escape/foco por teclado, 0 violações Axe e layout responsivo em `1440×900` e `390×844` com alvos `>= 44 px`). |
| `pnpm.cmd test` | 64 cenários públicos passaram em Chrome, Edge, Firefox e WebKit. |
| `git diff --check` | Passou sem erros de formatação ou espaços residuais. |

## Interface, contraste e revisão Apple Design

A composição da `/app/agenda` foi comparada visualmente à referência oficial `04_area_logada_agenda_box.png` em `1440×900` (visão **Dia** e visão **Semana**) e em `390×844` (lista vertical agrupada por box sem rolagem horizontal). A revisão segue a paleta oficial da Saints (`src/styles/palette.json`) e as diretrizes verificadas na skill `apple-design`:

- **Hierarquia e adaptabilidade** (`layout.md › Visual hierarchy`, `layout.md › Adaptability`): cabeçalho com período em caixa alta, controle segmentado `Dia | Semana`, barra compacta de navegação/filtros, grade principal à esquerda e painel de detalhes fixo à direita no desktop, convertendo para cartões agrupados verticalmente em `390 px` com as mesmas ações disponíveis.
- **Acessibilidade e estados** (`accessibility.md › Vision`, `accessibility.md › Mobility`): nenhum estado depende apenas de cor — todos os cartões combinam barra lateral semântica, marcador circular e rótulo explícito em português (`Confirmado`, `Aguardando recepção`, `Falta`, `Remarcado`, `Bloqueio`), com texto de bloqueio sobre superfície hachurada. Em `390 px`, botões primários, controles segmentados e campos mantêm altura mínima `>= 44 px` (`buttons.md › Best practices`). O auditor Axe registrou **0 violações** nas três vistas (`Dia 1440 px`, `Semana 1440 px` e `Mobile 390 px`) após corrigir atributos ARIA na grade e o rótulo `Próxima`/`Próximo` (WCAG 2.5.3).
- **Botões e copy pt-BR** (`buttons.md › Style`, `buttons.md › Role`, `pt-br-copy.md` — decisão de capitalização em sentence case e sugestões de rótulos da skill): apenas uma ação primária proeminente por contexto (`+ Nova reserva` no cabeçalho, `Confirmar reserva no box` quando pendente no painel), ações destrutivas (`Registrar falta`, `Cancelar`) em estilo secundário/erro com confirmação explícita e rótulos iniciados por verbo.
- **Contraste WCAG 2.x computado** via `.agents/skills/apple-design/scripts/contrast.mjs` sobre `src/styles/palette.json` (`dark-mode.md › Dark Mode colors` — mínimo `4.5:1`, meta `7:1` em texto pequeno):

| Par (texto / superfície) | Razão computada | Critério |
| --- | --- | --- |
| `#F5F5F5` (`--primary`) sobre `#08090B` (`--bg`) / `#111214` (`--surface`) / `#17181B` (`--elevated`) | `18.27:1` / `17.19:1` / `16.28:1` | OK (`>= 4.5:1`) |
| `#A3A3AA` (`--secondary`) sobre `#08090B` (`--bg`) / `#111214` (`--surface`) / `#17181B` (`--elevated`) | `7.95:1` / `7.48:1` / `7.08:1` | OK (`>= 4.5:1`) |
| `#8FCCA7` (`Confirmado` / `Aprovado`) sobre `#111214` e pílula `rgba(143,204,167,0.1)` | `10.14:1` / `8.50:1` | OK (`>= 4.5:1`) |
| `#E8C98A` (`Aguardando recepção`) sobre `#111214` e pílula `rgba(232,201,138,0.1)` | `11.74:1` / `9.66:1` | OK (`>= 4.5:1`) |
| `#FFB8B3` (`Falta` / botão perigo / alerta) sobre `#111214` e pílula `rgba(255,184,179,0.1)` | `11.39:1` / `9.42:1` | OK (`>= 4.5:1`) |
| `#000000` sobre `#FFFFFF` (botão primário) | `21.00:1` | OK (`>= 4.5:1`) |
| `#A3A3AA` / `#F5F5F5` em cartão cancelado (`opacity: 0.78` sobre `#08090B`) | `4.92:1` / `10.58:1` | OK (`>= 4.5:1`) |

## Pendências

- A migration `20261219130000_resource_reservations.sql` foi validada localmente em PostgreSQL embarcado (`PGlite` com `btree_gist`) e aguarda autorização explícita para aplicação em ambiente remoto/hospedado.
- A verificação concorrente de dois `POST`s simultâneos (`201` e `409`) foi validada em HTTP contra o provedor simulado e por restrição GiST em conexão `PGlite`; a validação em duas conexões PostgreSQL concorrentes permanece para homologação em ambiente hospedado.
- Os dados exercitados nas capturas e na prévia local são fictícios.
