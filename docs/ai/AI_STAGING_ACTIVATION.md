# Ativação Controlada da Saints IA em Staging

Este guia define a checagem obrigatória e a sequência segura para ativar a **Central Operacional da Saints IA**, o **gateway Gemini** e o **provedor de mídia** em ambiente de homologação (`staging`), sem exposição de segredos e sem chamadas reais ao Gemini fora de autorização explícita.

> **Estado atual do checkout local:** `backend/.env` está ausente neste checkout. Nenhuma chamada real à API do Gemini, migration remota ou deploy deve ser executada sem autorização explícita do fundador e credenciais válidas no servidor.

---

## 1. Portão de Autorização e Isolamento

Antes de configurar ou validar qualquer recurso em `staging`:

1. **Bloqueio de modo demonstração (`SAINTS_DEMO_MODE`):**
   - `SAINTS_DEMO_MODE` deve estar **ausente ou igual a `"0"`** em `staging`.
   - O bloqueio *fail-closed* em `src/config/environment.ts`, `src/config/site.ts`, `src/lib/auth.ts` e `src/proxy.ts` impede que `/app` abra sem sessão Supabase válida.
   - Valide a configuração com `pnpm.cmd env:check staging`.
2. **Higiene de segredos:**
   - Nunca gravar `GEMINI_API_KEY`, `SAINTS_AI_MEDIA_API_KEY` ou `SAINTS_AI_GATEWAY_SECRET` em código, Git, `.env.local` público ou variáveis `NEXT_PUBLIC_*`.
   - A chave do Supabase no Next.js e no FastAPI deve ser exclusivamente a chave **publicável (`sb_publishable_…` / `anon`)**, preservando RLS por organização e papel.
3. **Escopo da execução local:**
   - Toda verificação local automatizada usa provedores simulados/fixtures (`tests/fixtures/supabase.mjs`, `SAINTS_DEMO_MODE=1` em loopback ou `pnpm.cmd test:auth`), sem tráfego externo para o Google AI Studio.

---

## 2. Checklist de Ordem das Migrations (Supabase de Homologação)

Antes de aplicar migrations remotas (somente mediante autorização específica do fundador):

1. Consulte `supabase_migrations.schema_migrations` no projeto remoto (linha de base registrada em [HOMOLOGACAO.md](../HOMOLOGACAO.md): 19 entradas até `20261214193000_commercial_deal_totals.sql`).
2. Garanta os pré-requisitos pendentes anteriores às entregas do estúdio:
   - `20261212210000_connection_monitor.sql`
   - `20261213160000_ai_simulator_adoption.sql`
   - `20261216150000_capture_pages.sql` (**pré-requisito obrigatório** antes de `20261218195500_studio_access.sql`)
   - `20261216160000_google_reviews_engine.sql`
3. Aplique as migrations do estúdio e da Saints IA em ordem cronológica estrita:
   1. `20261218195500_studio_access.sql`
   2. `20261218201000_customer_assets.sql`
   3. `20261218202500_organization_catalog.sql`
   4. `20261218204000_commercial_quote_decisions.sql`
   5. `20261219130000_resource_reservations.sql`
   6. `20261219163000_studio_operations_returns.sql`
   7. `20261219180000_pilot_metrics.sql`
   8. `20261219190000_automotive_workspace_default.sql`
   9. `20261219193000_saints_ai_operations.sql` (cria `organization_ai_tool_audits` e `organization_ai_media_assets` com RLS por organização e `DELETE` bloqueado)
4. Aplique também as migrations das Sprints 4 e 5 após autorização:
   - `20261227120000_catalog_sizes_packages_and_quote_receipt.sql`
   - `20261227183000_studio_attendance_photo_checklist.sql`
5. Execute `pnpm.cmd test:db` localmente antes e valide `supabase_migrations.schema_migrations` e isolamento entre duas contas fictícias após a aplicação remota.

---

## 3. Configuração do Servidor Next.js e FastAPI

### 3.1 Variáveis do FastAPI (`backend/.env`)

Baseie-se em `backend/.env.example` (mantenha `backend/.env` fora do Git e restrito ao usuário do serviço):

| Variável | Finalidade |
| --- | --- |
| `GEMINI_API_KEY` | Chave do projeto Free/autorizado no Google AI Studio |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` |
| `SUPABASE_URL` | URL HTTPS do projeto Supabase de homologação |
| `SUPABASE_PUBLISHABLE_KEY` | Chave publicável (`sb_publishable_…` / `anon`) |
| `FRONTEND_ORIGIN` | Origem HTTPS exata do Next.js (igual a `SITE_URL`) |
| `SAINTS_AI_GATEWAY_SECRET` | Segredo compartilhado com o Next.js (>= 32 caracteres) |

### 3.2 Variáveis do Servidor Next.js

| Variável | Valor em `staging` / efeito |
| --- | --- |
| `SITE_ENVIRONMENT` | `staging` (ou `preview` durante prévia HTTPS autorizada) |
| `SITE_URL` | Origem HTTPS exata da homologação |
| `SAINTS_DEMO_MODE` | Ausente ou `0` |
| `SAINTS_AI_BACKEND_URL` | `http://127.0.0.1:8000` (loopback obrigatório) |
| `SAINTS_AI_GATEWAY_SECRET` | Mesmo segredo (>= 32 chars) de `backend/.env` |
| `SAINTS_AI_MEDIA_PROVIDER` | `gemini` (para saída do modo simulado; omitido em teste estrito sem provedor) |
| `SAINTS_AI_MEDIA_API_KEY` | Chave do provedor de imagem no servidor (ou fallback de `GEMINI_API_KEY` quando `SAINTS_AI_MEDIA_PROVIDER=gemini`) |
| `SAINTS_AI_MEDIA_MODE` | `strict` (exige provedor configurado; sem chave retorna HTTP `503 media_provider_unconfigured`) |
| `SAINTS_AI_IMAGE_MODEL` | `imagen-3.0-generate-002` (padrão em `media-provider.ts`) |

### 3.3 Comportamento Explícito da Trava `SITE_ENVIRONMENT` em `gemini-gateway.ts`

Observe a diferença deliberada entre o chat conversacional (`src/server/modules/assistant/gemini-gateway.ts`) e o provedor de mídia (`src/server/modules/assistant/media-provider.ts`):

- **`geminiTransport()` (`src/server/modules/assistant/gemini-gateway.ts`):** ativa o encaminhamento para o FastAPI/Gemini **somente** quando `SITE_ENVIRONMENT=local` **ou** (`SITE_ENVIRONMENT=preview` com `SAINTS_AI_PUBLIC_PREVIEW=1`) e `SAINTS_AI_BACKEND_URL` aponta para `http://127.0.0.1:...`.
- Sob **`SITE_ENVIRONMENT=staging`**, `geminiTransport()` retorna `undefined`: o chat operacional continua funcionando em modo `local_operations` (consultas ao banco, diagnósticos, WhatsApp e propostas em 2 etapas), **sem** chamar o Gemini externo.
- Já **`mediaProviderConfig()` (`src/server/modules/assistant/media-provider.ts`)** lê `SAINTS_AI_MEDIA_PROVIDER=gemini`, `SAINTS_AI_MEDIA_API_KEY` (ou `GEMINI_API_KEY`) e `SAINTS_AI_MEDIA_MODE=strict` independentemente de `SITE_ENVIRONMENT`.
- Portanto, para validar chat real do Gemini em prévia controlada de homologação, utilize `SITE_ENVIRONMENT=preview` + `SAINTS_AI_PUBLIC_PREVIEW=1` (conforme [SAINTS_AI.md](../SAINTS_AI.md#prévia-https-autorizada)) ou atualize explicitamente a trava de `gemini-gateway.ts` após autorização específica.

---

## 4. Checklist de Validação Controlada (Staging e Local)

### 4.1 Erro limpo `503` quando provedor de mídia estiver ausente

- **Comportamento esperado:** sem `SAINTS_AI_MEDIA_PROVIDER=gemini` + chave configurada, ao enviar `require_provider: true` em `POST /api/v1/organizations/{org}/assistant/media` (ou com `SAINTS_AI_MEDIA_MODE=strict`), o servidor responde **HTTP `503`** com `{ error: { code: "media_provider_unconfigured", ... } }`.
- **Critério de segurança:** nenhum segredo, variável de ambiente ou stack trace é exposto na resposta nem nos logs; nenhum ativo é gravado em `organization_ai_media_assets`.

### 4.2 Cota de mídia em 30 dias (`20` fotos / `5` vídeos)

- **Comportamento esperado:** `readMediaQuota` contabiliza ativos dos últimos 30 dias em `organization_ai_media_assets` por `organization_id` (`AI_MEDIA_LIMIT_IMAGES_30D = 20`, `AI_MEDIA_LIMIT_VIDEOS_30D = 5`).
- Ao atingir `20` fotos ou `5` vídeos na janela de 30 dias, a próxima solicitação retorna **HTTP `429`** (`code: "media_quota_exceeded"`), sem chamar o provedor externo e sem ultrapassar a cota.

### 4.3 Auditoria em `organization_ai_tool_audits`

- **Comportamento esperado:**
  - Consultas de leitura e diagnósticos (`diagnose_weekly_open_slots`, `diagnose_stale_quotes`) gravam trilha `action_kind = "read"`, `status = "executed"`.
  - Rascunhos de WhatsApp (`prepare_whatsapp_draft`) gravam `action_kind = "whatsapp"`, `status = "executed"`, sem envio automático.
  - Geração de mídia grava `action_kind = "media"`, `status = "executed"`.
  - Propostas de escrita seguem o ciclo `pending_confirmation` (validade 15 min) -> `confirmed` (com `confirmed_by` e `decided_at`) ou `cancelled`/`expired`.
  - RLS garante isolamento estrito entre organizações e bloqueia `DELETE` físico para `authenticated` e qualquer acesso `anon`.

### 4.4 Teste controlado com Gemini real (somente com autorização explícita e `backend/.env`)

Somente após autorização explícita do fundador e configuração de `backend/.env`:

1. Confirme `GET http://127.0.0.1:8000/ready` retornando pronto.
2. Execute o smoke test isolado de CLI com texto fictício (limite 64 tokens, 15s):
   ```powershell
   uv run --locked --directory backend python -m app.check_gemini --confirm-free-project
   ```
3. Inicie o FastAPI em loopback (`127.0.0.1:8000`) e o Next.js autenticado, abra `/app/assistant` com conta fictícia autorizada e envie uma pergunta fictícia (sem dados reais de clientes), registrando horário, status HTTP e eventual código de falha.

---

## 5. Escopo de Verificação Local (Sem Chamadas Reais ao Gemini)

No ambiente local (inclusive quando `backend/.env` está ausente), valide todos os controles operacionais e de falha limpa **sem** chamar a API real do Gemini:

1. **Contratos, diagnósticos e RBAC:** `pnpm.cmd test:unit`
2. **Schema, RLS e isolamento entre dois estúdios:** `pnpm.cmd test:db` (inclui `supabase/tests/saints-ai-operations.test.mjs`)
3. **Fluxo autenticado completo (`503 media_provider_unconfigured`, cota `20`/`5` -> `429 media_quota_exceeded`, `organization_ai_tool_audits`, RBAC e diagnósticos):** `pnpm.cmd test:auth`
4. **Demonstração em loopback (`SAINTS_DEMO_MODE=1`):** `pnpm.cmd test`
