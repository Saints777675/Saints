# Decisões arquiteturais

## Cadastro automotivo sem ativação manual · 31 de dezembro de 2026

O fundador dispensou a liberação da equipe Saints para cada estúdio novo. O cadastro autenticado cria o workspace e o vínculo de Dono pelas regras existentes do banco; o segmento automotivo vem do padrão de `organizations.segment`. Espaços anteriores com Dono são associados ao segmento por migration específica. Falhas de provisionamento levam ao formulário de configuração; a interface não promete acesso aprovado pela equipe. O fundador autorizou a aplicação das 30 migrations pendentes no projeto Supabase Saints e o histórico remoto foi alinhado aos arquivos locais.

## Posicionamento atual · Estúdio aberto em memória

Na fase atual, a página inicial (`/`) usa o hero orbital (`HomeOrbitalHero`) com apenas o botão **Entrar**, levando diretamente ao painel `/app` de **Estética Automotiva** em modo aberto com gravações em memória (sem links de `/login` ou `/register` e sem termos de piloto ou oferta empresarial). O menu **Soluções** direciona para `/estetica-automotiva`, com conteúdo resumido nos commits `730cef4`–`c2946bf`.

A **Etapa 10 (Saints IA)** mantém a assistente acessível no menu, em painel rápido global e em `/app/assistant`, com confirmação humana obrigatória antes de alterar dados e modo simulado explícito quando sem provedor externo.

As correções da **Sprint 1 de UI/responsividade** cobrem o respiro do cabeçalho flutuante em `/estetica-automotiva`, o preenchimento do grid de 3 boxes em **Hoje**, a largura dos links do menu móvel em tablets (`768px`–`820px`) e alvos mínimos de toque de `44px` nos atalhos rápidos.

## Decisões herdadas da fase autenticada (Etapa 06.1–06.2)

As decisões abaixo permanecem válidas para os contratos de persistência, isolamento e homologação do modo autenticado com PostgreSQL/Supabase.

| Decisão | Motivação e consequência |
| --- | --- |
| Checklist fotográfico privado com validação binária e tokens fail-closed (Sprint 5) | `POST .../photos` valida MIME declarado + magic bytes (JPEG/PNG/WebP), teto de 5 MiB e sanitização do nome (`<= 180` chars) antes de gravar no bucket privado `studio-attendance-photos` e na tabela `organization_service_attendance_photos`; a RPC `add_service_attendance_photo` trava o atendimento pai `FOR UPDATE` para impor o limite de 6 fotos por etapa sem corrida. Em `SAINTS_DEMO_MODE=1`, `GET .../photos/[photoId]` exige `organizationId === OPEN_STUDIO_ORG_ID` e token `(sig, exp)` válido em `signedPhotoTokens` (sem fallback para `openStudioIdentity()`), e o DDL de `storage` usa `to_regclass(...)` para manter compatibilidade com PGlite. |
| Rascunho inteligente de retorno sem alterar `defaultReturnWhatsAppMessage` (Sprint 5) | `buildSmartReturnWhatsAppDraft` e `suggestReturnMaintenanceTip` complementam `defaultReturnWhatsAppMessage` (mantida intacta para compatibilidade com testes e assistente) usando `last_service_at` hidratado e fallbacks seguros para campos ausentes ou inválidos, preservando abertura exclusivamente manual via `wa.me` e botão **Restaurar rascunho** em `StudioReturnsPanel.tsx`. |
| Arraste por ponteiro opcional na visão Dia da Agenda com rollback otimista (Sprint 5) | Em `AgendaDayGrid.tsx` e `AgendaWorkspace.tsx`, o arraste na visão Dia em desktop/tablet (`> 720px`) usa Pointer Events com limiar de `8px`, hit-test via `elementsFromPoint` sobre `.agenda-slot-cell` (contornando cartões sobrepostos) e sobreposição otimista revertida imediatamente ao receber `409`, mantendo o botão **Remarcar** acessível como alternativa completa por teclado e toque. |
| Preços por porte e pacotes em centavos inteiros opcionais (Sprint 4) | `organization_service_catalog` e `studioServiceInput` adicionam `is_package`, `package_items` e `price_{hatch,sedan,suv,picape}_cents` (`integer`, `0..999_999_999`, opcionais sem `.default(...)` na entrada) mantendo `resolveServicePriceCents` em centavos inteiros e preservando snapshots de `commercial_document_versions` e chamadas parciais legadas (como `update_service_price` da Saints IA). |
| Chave Pix do sinal isolada e somente cópia (Sprint 4) | `organization_business_profiles.pix_key` é editada apenas pelo Dono via `PATCH /api/v1/organizations/[organizationId]/studio-profile` (reutilizando `pixKey` de `business-profile.ts`). O link público `/o/[token]` e o comprovante interno expõem `pix_key` apenas quando `status = 'approved'` e somente com botão **Copiar Pix**, sem cobrança nem chamada a PSP externo. |
| Comprovante aprovado via RPC `SECURITY DEFINER` e impressão limpa (Sprint 4) | Como a política `AS RESTRICTIVE` (`studio_profile_settings`) bloqueia `member`/`viewer` na leitura direta de `organization_business_profiles`, `public.read_studio_quote_receipt` (`SECURITY DEFINER`) valida associação ativa ao estúdio e `quote_decision = 'approved'` para liberar `pix_key` e o resumo seguro da reserva vinculada (sem `operational_notes`). A folha `.quote-sheet` e `.quote-receipt-card` usam `@media print` em fundo `#ffffff` e texto `#111111` para geração limpa de PDF. |
| Organização ativa em URL e cookie validado | Links diretos mantêm contexto. O servidor confere cada seleção. A troca explícita persiste a preferência sem mudar os papéis. |
| Busca invocadora no PostgreSQL | A busca normaliza acentos, usa correspondência parcial e desempate por identificador. As relações são limitadas à organização e submetidas às políticas existentes. O termo vai no corpo JSON e os resultados são privados. |
| Eventos transacionais de retorno | As notificações individuais reaproveitam eventos existentes, com chave de deduplicação e persistência. Categorias futuras passam a existir com seus próprios eventos de negócio. |
| Revisão e idempotência | Preferências usam revisão para evitar sobrescrita concorrente. Novos orçamentos recebem identificador de criação quando a migration está disponível. Mudanças nos pedidos preservam o controle de revisão existente. |
| Admissão da IA antes da fila | Uma conta tem limite próprio de resultados, e a cota é verificada antes da alocação compartilhada. A conclusão e o cancelamento liberam a capacidade ativa. |
