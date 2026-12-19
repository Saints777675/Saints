# Etapa 10 · Reativação da Saints IA em qualquer segmento

## Entrega

- **Disponibilidade universal (qualquer segmento):** a **Saints IA** volta a ficar acessível tanto no menu lateral quanto em 1 clique pelo botão global **Saints IA** no cabeçalho autenticado (`AssistantQuickLauncher`), que abre o painel deslizante (`<dialog class="saints-ai-drawer">`) em qualquer tela logada (`/app`, `/app/agenda`, `/app/sales/proposals`, `/app/sales/contacts`, `/app/settings/workspace`, `/app/assistant`) com contexto automático da organização, segmento, papel e tela atual, fechamento por `Escape` com restauração de foco e atalho **Abrir em tela cheia** (`/app/assistant?organization=...`).
- **Estética Automotiva e workspaces gerais:** `segmentNavigation.estetica_automotiva` exibe `Hoje`, `Agenda`, `Orçamentos`, `Clientes e veículos`, `Saints IA` e `Configurações` (Dono); `src/proxy.ts` inclui `/app/assistant` em `studioPages` e `src/app/app/layout.tsx` permite que contas de workspaces sem segmento (`geral`) abram `/app/assistant` com `WorkspaceFrame`, menu lateral (`essentialNavigation`), drawer rápido e vocabulário adaptado sem alterar o comportamento de `944d17b` nas demais rotas.
- **Central operacional Saints IA (`OperationalAssistantPanel`):** integrada tanto no drawer global quanto na tela cheia `/app/assistant` (preservando `GeminiChat` e seus fluxos anteriores), com quatro abas acessíveis (`Conversa e comandos`, `WhatsApp`, `Criar foto e vídeo`, `Auditoria`), pílulas de contexto (workspace, segmento, papel e tela), atalhos contextuais por segmento e renderização segura em Markdown (`ReactMarkdown` com lista fechada de elementos).
- **Inspeção de dados e ajuda contextual:** responde dúvidas sobre o software adaptadas ao vocabulário do segmento ativo (`estetica_automotiva` ou `geral`) e consulta dados reais exclusivamente da organização autenticada via `organizationAccess`, sem aceitar sobrescrita de `organization_id` no corpo da requisição.
- **RBAC rigoroso no servidor e no banco:**
  - **Dono (`owner`):** leitura, operações diárias, WhatsApp, mídia IA e edições sensíveis (`update_service_price`, `update_box`, `update_workspace_settings`).
  - **Recepção / equipe (`member`):** leitura, operações diárias, WhatsApp e mídia IA; recebe HTTP `403` (`forbidden`) ao tentar propor ou confirmar alterações de preço, boxes ou configurações do workspace/site, tanto via ferramenta quanto via linguagem natural.
  - **Consulta (`viewer`):** somente leitura e ajuda sobre o software; qualquer mutação, rascunho de WhatsApp ou geração de mídia retorna HTTP `403`.
- **Confirmação humana em 2 etapas + auditoria:** toda ação de escrita valida RBAC e parâmetros, grava uma proposta `pending_confirmation` (validade de 15 minutos, uso único) em `organization_ai_tool_audits` com `before_snapshot` e `after_snapshot` estruturados e renderiza o cartão **Prévia da alteração (Antes / Depois)** com **Confirmar ação** e **Cancelar** — sem alterar nenhuma tabela de negócio antes da confirmação. Confirmar revalida sessão, organização, papel, expiração e uso único (`409 proposal_already_decided` em replay, `410 proposal_expired` quando expirada), executa o serviço real e atualiza a auditoria para `confirmed`. Cancelar grava `cancelled` preservando os dados intactos.
- **Rascunho de WhatsApp sem disparo automático:** monta a mensagem a partir de dados reais do contato/veículo/orçamento/retorno da organização ativa, exibe destinatário e telefone verificados, campo `<textarea>` editável, link externo reativo **Abrir no WhatsApp** (`https://wa.me/...`, `target="_blank"`, `rel="noopener noreferrer"`) e aviso explícito de que nenhuma mensagem é enviada automaticamente.
- **Criação de fotos e vídeos com cotas e modo simulado transparente:** suporta geração de **Foto** e **Vídeo** com seleção de proporção (`1:1`, `4:5`, `9:16`, `16:9`), cota de 30 dias por organização (`20` fotos e `5` vídeos -> HTTP `429 media_quota_exceeded`), provedor real configurável por ambiente (`SAINTS_AI_MEDIA_PROVIDER=gemini` + `SAINTS_AI_MEDIA_API_KEY`/`GEMINI_API_KEY`), modo demonstração claramente rotulado (`Demonstração · modo simulado`) quando sem chave configurada, botão **Baixar** e **Salvar nos ativos da organização** (`PATCH .../media/[assetId]`), e falha limpa HTTP `503` (`media_provider_unconfigured`) em modo estrito (`require_provider: true` ou `SAINTS_AI_MEDIA_MODE=strict`) sem expor segredos ou stack trace.

## Arquivos e migration

| Área | Arquivos |
| --- | --- |
| Contratos e serviços | `src/features/assistant/ai-operations-contract.ts`, `src/server/modules/assistant/operations.ts`, `src/server/modules/assistant/media-provider.ts`, `src/server/core/api.ts` |
| API Next.js | `src/app/api/v1/organizations/[organizationId]/assistant/route.ts`, `.../assistant/proposals/[proposalId]/route.ts`, `.../assistant/media/route.ts`, `.../assistant/media/[assetId]/route.ts` |
| FastAPI (contexto opcional) | `backend/app/contracts.py`, `backend/app/chat.py` |
| Navegação e UI | `src/proxy.ts`, `src/app/app/layout.tsx`, `src/app/app/[section]/page.tsx`, `src/features/workspace/command-catalog.ts`, `src/features/workspace/WorkspaceNav.tsx`, `src/features/workspace/Frame.tsx`, `src/features/assistant/AssistantQuickLauncher.tsx`, `src/features/assistant/OperationalAssistantPanel.tsx`, `src/features/assistant/GeminiChat.tsx`, `src/styles/saints-ai-ops.css` |
| Banco e fixtures | `supabase/migrations/20261219193000_saints_ai_operations.sql`, `supabase/tests/saints-ai-operations.test.mjs`, `tests/fixtures/supabase.mjs` |
| Verificações e docs | `tests/unit/ai-operations-contract.test.mjs`, `tests/auth/saints-ai-operations.spec.ts`, `tests/auth/studio-access.spec.ts`, `tests/auth/studio-quotes.spec.ts`, `playwright.auth.config.ts`, `docs/stages/ESTETICA_10_SAINTS_IA_REPORT.md`, `docs/ai/AI_PROGRESS.md`, `docs/BACKEND_ARCHITECTURE.md`, `CHANGELOG.md` |

A migration `20261219193000_saints_ai_operations.sql` cria `organization_ai_tool_audits` e `organization_ai_media_assets` de forma agnóstica a segmento (compatível com `estetica_automotiva`, workspaces sem segmento e segmentos futuros), com índices compostos por organização/data, RLS estrita por associação e papel (`owner`, `admin`, `member`, `viewer`), transição controlada de propostas `pending_confirmation` para estado final, bloqueio de `DELETE` físico para `authenticated` e negação total para `anon`.

## Verificação local

| Comando | Resultado |
| --- | --- |
| `pnpm.cmd typecheck` | Passou com saída `0`. |
| `pnpm.cmd lint` | Passou com saída `0` (`eslint src tests`). |
| `pnpm.cmd build` | Build de produção Next.js 16.4.6 compilado com saída `0` (27 páginas estáticas + rotas `/api/v1/organizations/[organizationId]/assistant*`). |
| `pnpm.cmd test:unit` | 51 testes passaram, 0 falharam (inclui 4 novos testes em `tests/unit/ai-operations-contract.test.mjs` cobrindo classificação RBAC, `buildAiWhatsAppUrl`, `formatCentsPtBr`, constantes de cota/TTL e todos os esquemas Zod). |
| `pnpm.cmd test:db` | 20 testes passaram em PostgreSQL embarcado (`PGlite` com `btree_gist`), incluindo `supabase/tests/saints-ai-operations.test.mjs` (isolamento entre Estúdio A, Estúdio B e workspace geral, papéis `owner`/`member`/`viewer`/`anon`, transição de uso único e bloqueio de `DELETE`). |
| `pnpm.cmd test:auth saints-ai-operations.spec.ts studio-today.spec.ts agenda.spec.ts studio-quotes.spec.ts studio-access.spec.ts` | 6 cenários passaram (5 arquivos de teste) com Supabase simulado. `saints-ai-operations.spec.ts` validou menu lateral e drawer global em Estética Automotiva e workspace geral, ajuda contextual por segmento, isolamento `404` Studio B -> Studio A, rejeição `400` para `organization_id` no corpo, RBAC `403` para Recepção e `viewer`, cancelamento sem mutação, confirmação em 2 etapas atualizando preço de `Polimento técnico` (`R$ 1.450,00 -> R$ 1.950,00`) + auditoria `confirmed` + replay `409`, WhatsApp editável com link `wa.me` reativo e zero envio automático, geração de foto e vídeo simulados com badge/download/salvamento/persistência de cota, modo estrito `503 media_provider_unconfigured` sem vazamento de segredos/stack, fechamento por `Escape` com restauração de foco, 0 violações Axe e responsividade `1440×900` e `390×844` com alvos `>= 44 px`. |
| `pnpm.cmd test` | 12 cenários públicos passaram em Chrome, Edge, Firefox e WebKit (`tests/automotive-only.spec.ts` e `tests/workspace.spec.ts`). |
| `uv run --directory backend python -m pytest -q` | Bloqueado pelo Controle de Aplicativo do Windows ao executar `backend\.venv\Scripts\python.exe` (`os error 4551`); diff de `backend/app/contracts.py` e `backend/app/chat.py` revisado linha a linha quanto a sintaxe e retrocompatibilidade. |
| `git diff --check` | Passou sem erros de formatação ou espaços residuais. |

## Interface, acessibilidade e contraste WCAG

A interface segue `src/styles/palette.json` (sem uso de `--muted` em texto) e foi auditada com Axe (0 violações em `dialog.saints-ai-drawer`, `/app/assistant` em `1440×900` e `390×844`) e `.agents/skills/apple-design/scripts/contrast.mjs`:

| Par (texto / superfície) | Razão computada | Critério |
| --- | --- | --- |
| `#F5F5F5` (`--primary`) sobre `#08090B` / `#0D0E10` / `#111214` / `#17181B` / `#202124` | `18.27:1` / `17.71:1` / `17.19:1` / `16.28:1` / `14.77:1` | OK (`>= 4.5:1`) |
| `#A3A3AA` (`--secondary`) sobre `#08090B` / `#0D0E10` / `#111214` / `#17181B` / `#202124` | `7.95:1` / `7.70:1` / `7.48:1` / `7.08:1` / `6.42:1` | OK (`>= 4.5:1`) |
| `#FFFFFF` (`--white`) sobre `#202124` (aba ativa) | `16.10:1` | OK (`>= 4.5:1`) |
| `#08090B` (`--bg`) sobre `#F5F5F5` (botão de mídia selecionado) | `18.27:1` | OK (`>= 4.5:1`) |
| `#FFB8B3` (`--error`) sobre `#17181B` (alerta de erro) | `10.79:1` | OK (`>= 4.5:1`) |
| `#000000` sobre `#FFFFFF` (botão primário) | `21.00:1` | OK (`>= 4.5:1`) |

## Ajustes encontrados na verificação

- Corrigida violação `landmark-unique` apontada pelo Axe em `src/features/assistant/OperationalAssistantPanel.tsx` quando múltiplos cartões de proposta/WhatsApp coexistiam no histórico de turnos, tornando o `aria-label` único por identificador do registro.
- Adicionada renderização segura via `ReactMarkdown` (allowlist fechada sem HTML bruto) em `.saints-ai-turn-answer` para eliminar asteriscos literais (`**...**`) nas respostas operacionais.
- Incluído `**/saints-ai-operations.spec.ts` em `playwright.auth.config.ts` e atualizada a expectativa da lista de links do menu lateral em `tests/auth/studio-access.spec.ts` e `tests/auth/studio-quotes.spec.ts` para refletir o item **Saints IA**.

## Pendências

- A migration `20261219193000_saints_ai_operations.sql` foi validada localmente em PostgreSQL embarcado (`PGlite`) e aguarda autorização explícita para aplicação em ambiente remoto/hospedado.
- A geração real de mídia depende de configuração de provedor autorizado no servidor (`SAINTS_AI_MEDIA_PROVIDER=gemini` e chave `SAINTS_AI_MEDIA_API_KEY` ou `GEMINI_API_KEY`); no ambiente local sem chave, opera em modo demonstração explicitamente rotulado e retorna HTTP `503` limpo quando `require_provider: true` ou `SAINTS_AI_MEDIA_MODE=strict`.
- A suíte Python (`pytest`) requer ambiente sem bloqueio de Controle de Aplicativo para o interpretador do `.venv`.
