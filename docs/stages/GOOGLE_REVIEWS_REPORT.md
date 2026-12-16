# Relatório · Motor de Avaliações no Google

Data de conclusão local: 16 de dezembro de 2026.  
Branch: `codex/google-reviews-engine`.

## Política do Google consultada e domínios aceitos

- **Data da consulta:** 16 de dezembro de 2026.
- **Fontes consultadas:** Google Maps User Contributed Content Policy (seções de Fake Engagement e Rating Manipulation) e documentação oficial do Google Business Profile ("Pedir avaliações" / "Get more reviews").
- **Regras aplicadas no sistema:**
  - Elegibilidade uniforme para todos os atendimentos concluídos (`outcome = 'won'`), respeitando apenas ativação na empresa, ausência de opt-out e intervalo mínimo em dias. Feedback privado, nota ou sentimento nunca filtram nem bloqueiam o convite público.
  - Texto neutro em português brasileiro, sem pedido de nota específica e sem descontos, brindes ou qualquer incentivo (`checkInviteNeutrality`).
  - Feedback privado em página paralela e opcional (`/r/[token]/feedback`), mantendo o botão de avaliação pública no Google sempre visível e acessível antes e após o envio do comentário privado.
- **Domínios oficiais aceitos (somente HTTPS, sem credenciais, parâmetros extras ou âncoras):**
  - `https://g.page/r/<codigo>/review` (link curto oficial gerado no Perfil da Empresa no Google).
  - `https://search.google.com/local/writereview?placeid=<PlaceID>` (link direto oficial por Place ID do Google Maps / Business Profile).

## Arquivos alterados e criados

- Banco e testes PGlite:
  - `supabase/migrations/20261216160000_google_reviews_engine.sql`
  - `supabase/tests/google-reviews.test.mjs`
- Validação, módulo de servidor, adaptador e rotas:
  - `src/features/reviews/url.mjs`
  - `src/features/reviews/validation.ts`
  - `src/server/modules/reviews/transport.ts`
  - `src/server/modules/reviews/service.ts`
  - `src/features/workspace/business-profile.ts`
  - `src/server/modules/organizations/business-profile.ts`
  - `src/features/workspace/business-profile-action.ts`
  - `src/app/api/v1/organizations/[organizationId]/reviews/route.ts`
  - `src/app/r/[token]/route.ts`
  - `src/app/r/[token]/feedback/page.tsx`
  - `src/app/r/[token]/feedback/PublicPrivateFeedbackForm.tsx`
  - `src/app/api/v1/public/reviews/[token]/feedback/route.ts`
  - `src/app/robots.ts`
- Interface e estilos:
  - `src/features/workspace/BusinessProfileForm.tsx`
  - `src/features/workspace/Settings.tsx`
  - `src/features/reviews/GoogleReviewsPanel.tsx`
  - `src/features/reviews/DealReviewInvite.tsx`
  - `src/features/reviews/ContactReviewControls.tsx`
  - `src/features/commercial/Deals.tsx`
  - `src/features/crm/OpportunityBoard.tsx`
  - `src/features/commercial/Contacts.tsx`
  - `src/features/commercial/CommercialWorkspace.tsx`
  - `src/styles/workspace.css`
- Testes e documentação:
  - `tests/unit/google-reviews.test.mjs`
  - `tests/fixtures/supabase.mjs`
  - `tests/auth/google-reviews.spec.ts`
  - `CHANGELOG.md`
  - `docs/BACKEND_ARCHITECTURE.md`

## Verificações executadas

- `pnpm test:unit`: 35 testes executados, 35 aprovados (inclui validação de URLs oficiais, neutralidade do texto e critério único de elegibilidade).
- `pnpm test:db`: 11 suítes PostgreSQL embarcadas (PGlite) aprovadas (inclui constraint de URL, idempotência, concorrência de convite único por negociação, intervalo mínimo por contato, opt-out, retry de falha, cancelamento, exclusão de histórico do contato, feedback paralelo e isolamento por RLS entre organizações).
- `pnpm lint`: aprovado sem erros nem avisos.
- `pnpm typecheck`: aprovado sem erros.
- `pnpm build` (com configuração de teste local): compilado com sucesso (rotas `/api/v1/organizations/[organizationId]/reviews`, `/api/v1/public/reviews/[token]/feedback`, `/r/[token]` e `/r/[token]/feedback`).
- `pnpm test:auth` (com `SAINTS_TEST_PRODUCTION=1`): 26 de 27 testes aprovados, incluindo `google-reviews.spec.ts` (fluxo completo em 390, 768 e 1440 px, teclado, Axe, opt-out, exclusão de histórico e isolamento entre organizações) e `essential.spec.ts`. Houve 1 falha pré-existente fora do escopo desta entrega em `tests/auth/flows.spec.ts:50` por contraste `#77787d` sobre `#0e0f11` na agenda de retornos (`FollowUps.tsx`).

## Limitações, separação de ambientes e pendências

- **Validação local vs. homologação hospedada:** toda a execução ocorreu localmente com PGlite e provedor simulado (`tests/fixtures/supabase.mjs`). Nenhuma migration remota foi aplicada e nenhum deploy foi executado.
- **Canal de envio externo:** o envio automático no encerramento e o disparo real por WhatsApp ou e-mail permanecem desligados até existir um canal de envio homologado e autorização específica do fundador. Sem canal homologado, a equipe revisa o texto pronto e registra o envio manual.
- **Avaliação de impacto:** a evolução do total de avaliações públicas no Google depende do acompanhamento semanal manual durante o piloto com dados reais.

## Correções da auditoria do fluxo

- A migration incremental `20261216170000_google_review_delivery_safeguards.sql` gera o texto e o token no banco. Convites pendentes e falhos anteriores recebem o modelo neutro. Os registros enviados preservam o texto histórico.
- Em Vendas, a equipe prepara e copia o convite. O estado só passa a enviado manual quando o operador confirma o envio e declara a autorização do contato. A confirmação fica registrada com data e operador. Registros manuais anteriores à mudança são identificados no histórico.
- O banco verifica a recusa do contato nas novas tentativas. A exclusão do histórico preserva o opt-out e guarda apenas a referência técnica da negociação já convidada, sem texto, contato ou link do convite, para evitar um novo disparo no mesmo atendimento.
- O resumo considera todo o histórico mantido no workspace, com envios e cliques simulados em contadores separados. O link vence após 30 dias e acessos repetidos em menos de um segundo não aumentam a contagem. O banco aceita um feedback por convite. O feedback continua opcional.
- Lint, tipagem e build passaram. Passaram 38 testes unitários e 12 de banco, incluindo o resumo com 61 convites, expiração, opt-out e isolamento. A regressão autenticada passou com 31 testes. O cenário do Motor foi repetido após os ajustes finais, com duas sessões de operadores fazendo solicitações em paralelo no provedor simulado, falha ao copiar, uso por teclado e larguras de 390, 768 e 1440 px.
- A migration e os fluxos foram validados localmente com dados fictícios. A aplicação em ambiente hospedado, a conferência em leitor de tela e o teste com um canal de envio real permanecem pendentes.
