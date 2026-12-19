# Etapa 06 · Orçamento do estúdio

## Entrega

- **Orçamentos** abre a visão por status dentro de Vendas. Dono e Recepção podem criar um rascunho vinculado a um cliente e veículo já cadastrados, consultar o detalhe e editar enquanto a versão ainda está em rascunho. O filtro inclui Rascunho, Enviado, Aprovado, Recusado e Expirado.
- Os itens vêm do catálogo ativo e aceitam descrição, quantidade inteira e valor unitário em reais. O preço base serve de preenchimento inicial e o servidor calcula o total em centavos. A validade inclui o último dia informado no fuso do estúdio.
- Compartilhar ou copiar o link marca o orçamento como enviado e congela a versão. A abertura de `wa.me` usa o WhatsApp do contato do CRM e a mensagem inclui o link. O envio da mensagem depende da ação do usuário no WhatsApp.
- O link público mostra estúdio, veículo, itens, total, validade e decisão. A resposta fica visível no histórico interno com data e hora. Recompartilhar uma versão gera outro link para a mesma versão, com a mesma validade e a mesma decisão.

## Arquivos e migration

| Área | Arquivos |
| --- | --- |
| Workspace | `src/app/app/sales/[view]/page.tsx`, `src/app/app/page.tsx`, `src/features/workspace/WorkspaceNav.tsx`, `command-catalog.ts`, `src/features/commercial/CommercialPage.tsx`, `StudioQuotes.tsx`, `StudioQuoteEditor.tsx`, `StudioQuoteShare.tsx` |
| Link público e estilos | `src/app/o/[token]/page.tsx`, `QuoteDecisionPanel.tsx`, `src/app/api/v1/public/quotes/[token]/decision/route.ts`, `src/features/commercial/QuoteItems.tsx`, `src/styles/quotes.css`, `next.config.ts` |
| Contrato e serviços | `src/features/commercial/studio-quote-contract.ts`, `contracts.ts`, `src/server/modules/crm/studio-quotes.ts`, `commercial.ts`, `src/server/core/api.ts` |
| Banco | `supabase/migrations/20261218204000_commercial_quote_decisions.sql` |
| Verificações | `supabase/tests/studio-quotes.test.mjs`, `tests/auth/studio-quotes.spec.ts`, `tests/fixtures/supabase.mjs` |

A migration acrescenta campos a documentos e versões, uma visão de consulta com RLS, e uma tabela privada de hashes. As chaves compostas conferem que veículo e cliente pertençam à mesma organização e que o link aponte para a versão do documento. A leitura pública usa uma projeção específica. A decisão é registrada sob bloqueio do documento e usa a hora verificada após adquirir o bloqueio. O servidor e o banco limitam solicitações públicas, e as rotas excluem cache, referência e indexação.

## Verificação local

| Comando | Resultado |
| --- | --- |
| `git status`, `git pull --ff-only` | A cópia local estava atualizada. Os arquivos locais anteriores foram preservados. |
| `pnpm typecheck`, `pnpm lint`, `pnpm build` | Verificações passaram. O build autenticado também compilou com `SAINTS_AUTH_TEST=1`. |
| `pnpm test:unit` | 38 testes passaram. |
| `pnpm test:db` | 16 testes passaram em PostgreSQL embarcado. O cenário novo aplica todas as migrations e verifica totais, revisão, duas organizações, veículo e serviço de outro estúdio, hash, validade no fuso do estúdio, repetição, limitação por token e versão aprovada. |
| `pnpm test:auth studio-quotes.spec.ts organization-catalog.spec.ts studio-access.spec.ts customer-assets.spec.ts commercial.spec.ts commercial-context.spec.ts` | Seis cenários passaram com Supabase simulado, incluindo cadastro, revisão, compartilhamento, filtro, total adulterado ignorado, histórico, isolamento e duas decisões HTTP simultâneas com respostas `200` e `409`. O link expirado recebeu `410`. |
| `pnpm test` | 64 cenários públicos passaram em Chrome, Edge, Firefox e WebKit. |
| `git diff --cached --check`, `gitleaks git --pre-commit --staged --redact --no-banner` | Verificações do conteúdo preparado passaram. |

A revisão renderizada conferiu o workspace e a página pública. Em 390 px, a página de decisão preservou áreas de toque de 44 px e funcionou por teclado, com foco no resultado ou na mensagem de erro. O axe encontrou zero violações no conteúdo principal da página pública. A abertura de `wa.me` foi interceptada no teste para conferir destinatário e mensagem. A lista e o link público fictício foram abertos na prévia local.

## Interface e pendências

A revisão Apple Design usa a hierarquia de leitura, grupos de conteúdo e foco explícito para o resultado e as mensagens de erro (`layout.md › Visual hierarchy`, `buttons.md › Best practices` e `accessibility.md`). O detalhe público reutiliza itens, controles e tokens escuros da Saints. As capturas `05_area_logada_orcamentos.png` e `06_cliente_final_aprovacao_mobile.jpg` não foram localizadas nas pastas consultadas.

- O limite por processo para solicitações sem token conhecido reinicia com o servidor. O limite por token válido é persistido no banco. A migration aguarda homologação em ambiente autorizado.
- A revisão concorrente usa dois pedidos HTTP simultâneos com provedor simulado. O PostgreSQL embarcado valida as transições da migration em conexão única. A execução em conexões PostgreSQL independentes permanece para homologação.
- A prévia local usa dados fictícios. Os links gerados nessa prévia só abrem no ambiente local.
