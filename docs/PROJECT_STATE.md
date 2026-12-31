# Estado do projeto

## Estado atual · acesso automotivo autenticado

Na prévia local com Supabase Saints, o cadastro por e-mail e senha inicia a sessão sem confirmação e provisiona automaticamente o workspace automotivo. O login abre o estúdio da conta. O fundador autorizou a aplicação das 30 migrations pendentes no projeto hospedado; o histórico remoto está alinhado às 36 migrations locais. A conta atual abriu **Hoje**, Agenda, Orçamentos, Clientes e veículos, Saints IA e Configurações na prévia. [Relatório do acesso imediato](stages/AUTH_SELF_SERVE_REPORT.md)

O modo aberto em memória descrito abaixo permanece como registro da fase anterior e da configuração de demonstração; não descreve o fluxo autenticado usado na prévia atual.

## Estado anterior (estúdio aberto em memória)

A página inicial (`/`) apresenta o hero orbital (`HomeOrbitalHero`) com a proposta geral de gestão com IA da Saints e botão **Entrar** apontando direto para `/app`, sem login ou cadastro. O menu **Soluções** leva à página de **Estética Automotiva** (`/estetica-automotiva`), que reúne a demonstração interativa no celular, o bento dos módulos, os três benefícios resumidos, as funcionalidades do painel, o fluxo de cinco etapas, rotinas e dúvidas frequentes.

No estado atual, `/app` abre diretamente um estúdio fictício de **Estética Automotiva** com gravações em memória. As rotas antigas `/login` e `/register` redirecionam para `/app`, e rotas empresariais legadas (`/platform`, `/app/sales/opportunities`, `/app/crm`) redirecionam para `/` ou `/app`.

A **Etapa 10 (Saints IA operacional)** mantém a assistente reativada no menu lateral, no botão rápido do cabeçalho (`AssistantQuickLauncher`) e em `/app/assistant`, com consulta de dados do estúdio, confirmação humana em duas etapas, rascunho manual de WhatsApp e biblioteca de mídia com modo simulado identificado.

A **Sprint 1 de UI e responsividade** ajusta:
- o respiro superior de `/estetica-automotiva` (`.landing-hero.segment-hero`) sob o cabeçalho flutuante em `390px`, `768px`, `862px` e `1440px`;
- o grid de boxes de **Hoje** (`.today-boxes-grid`) para eliminar o vão vazio ao exibir 3 boxes em 2 colunas;
- o menu móvel em tablets (`768px`–`820px`) e a altura mínima de toque (`44px`) nos atalhos rápidos (`Orçamentos`, `Configurações`) em `WorkspaceActions.tsx`.

A **Sprint 4 (comercial e orçamentos)** amplia catálogo, propostas e comprovante pós-aprovação (com paridade em `src/server/open-studio/`, `tests/fixtures/supabase.mjs` e `supabase/migrations/20261227120000_catalog_sizes_packages_and_quote_receipt.sql`, mantida estritamente local na working tree sem commits, pushes, migrations remotas ou deploys):
- preços sugeridos por porte do veículo (`hatch`, `sedan`, `suv`, `picape`) validados exclusivamente em centavos inteiros (`0..999_999_999`) e marcação de pacotes/combos (`is_package`, `package_items`) no catálogo e na edição de orçamentos, sem alterar snapshots já salvos;
- chave Pix opcional do sinal por estúdio (`organization_business_profiles.pix_key` via `PATCH /api/v1/organizations/[organizationId]/studio-profile`), isolada por organização e restrita à exibição/cópia manual (**Copiar Pix**, sem pagamento automático);
- comprovante pós-aprovação (`ApprovedQuoteReceiptPanel` + RPC `read_studio_quote_receipt` `SECURITY DEFINER` compatível com `member`/`viewer` sob RLS restritiva) em `/o/[token]` e no detalhe interno do orçamento `approved`, reunindo resumo da reserva vinculada, **Copiar Pix** e **Baixar / Imprimir comprovante (PDF)** com `@media print` em fundo claro e alto contraste.

A **Sprint 5 (operação de pátio, Agenda e retornos)** implementa localmente (sem commits, pushes, migrations remotas ou deploys, com `HEAD` em `c2946bf` e paridade em `src/server/open-studio/` e `tests/fixtures/supabase.mjs`) os entregáveis R1–R4:
- **R1 — Checklist fotográfico no Hoje**: `StudioAttendanceChecklist` integrado a `StudioTodayWorkspace.tsx` e `supabase/migrations/20261227183000_studio_attendance_photo_checklist.sql` para fotos de `entrada` e `entrega` no bucket privado `studio-attendance-photos` (JPEG/PNG/WebP até 5 MiB validados por MIME + magic bytes, até 6 fotos por etapa com bloqueio `FOR UPDATE`), `pre_existing_damage_notes`, `promo_consent` / `promo_consent_at`, URLs assinadas curtas no modo real e URLs locais assinadas fail-closed em `SAINTS_DEMO_MODE=1`;
- **R2 — Retorno inteligente no WhatsApp**: `suggestReturnMaintenanceTip` e `buildSmartReturnWhatsAppDraft` (preservando `defaultReturnWhatsAppMessage`) com hidratação de `last_service_at` e restauração de rascunho editável em `StudioReturnsPanel.tsx`, mantendo abertura manual via `wa.me` sem envio automático;
- **R3 — Drag-and-drop opcional na visão Dia da Agenda**: arraste por ponteiro em `AgendaDayGrid.tsx` e `AgendaWorkspace.tsx` para desktop e tablet (`> 720px`) com posicionamento otimista, rollback visual imediato e alerta em português em conflitos `409`, preservando o botão **Remarcar** por teclado e toque (`>= 44px`);
- **R4 — Isolamento multi-tenant e modularidade Open-Studio**: validação estrita por `organization_id`, RLS no banco e no Storage, validação sintática/unitária/DB da camada servidora concluída e consolidação da suíte E2E completa aguardando a bateria final de validação.

A Etapa 1 da evolução multissetor estabelece a referência de regressão da Estética Automotiva. [Diagnóstico e evidências](stages/SAINTS_GESTAO_01_DIAGNOSTICO.md)

## Fase anterior (autenticada · Etapas 06.1–09)

As regras de persistência, autenticação e isolamento entre organizações foram verificadas separadamente com PostgreSQL embarcado. A homologação do acesso autenticado permanece prevista para a Etapa 2 da evolução multissetor.

- O piloto autenticado de Estética Automotiva (Etapa 09) documenta o fluxo local de orçamento, agenda por box, entrega, retorno e métricas para a equipe Saints. [Relatório consolidado da Etapa 09](stages/ESTETICA_09_REPORT.md)
- A Etapa 06.2 implementou o fluxo comercial autenticado sobre o workspace da 06.1, com [resultados e limites](stages/STAGE_06_02_REPORT.md) separados da implantação hospedada. As subetapas 06.3 a 06.6 continuam planejadas. O [plano mestre](SAINTS_BUSINESS_EXPERIENCE.md) conserva o inventário inicial e seus critérios.
