# Auditoria e relatório da Etapa 05

## Base e evidência

A entrega usa a branch isolada `codex/saints-ai-engine`, a partir de `03b0a8c`. O Supabase consultado informa seis migrations aplicadas, até `20261128153000`. As novas migrations foram preparadas localmente. A alteração de schema hospedado depende de autorização e planejamento de recuperação. A credencial compartilhada anteriormente não foi usada nos testes.

| Encontrado na base | Ação |
| --- | --- |
| O desenho de chat variava quando o provedor ficava desativado. | O workspace autenticado usa o mesmo shell e indica quando responde pela base de ajuda. |
| O histórico só filtrava os itens carregados e faltavam controles de organização. | Busca no servidor por título, renomeação, favoritos, arquivo e restauração. |
| O contexto usava apenas histórico recente da conversa. | Memórias escritas pela conta, controladas por consentimento e escopo. |
| A configuração do modelo tratava todas as perguntas com o mesmo esforço. | Seleção de esforço compatível com o mesmo modelo, sem fallback de fornecedor ou custo. |
| A cota mensal existia só na memória do processo. | A reserva SQL por usuário recebe janela mensal. A cota global ainda é local ao processo. |

## Testes

| Verificação | Resultado local em 3 de dezembro de 2026 |
| --- | --- |
| `pnpm lint`, `pnpm build` e `pnpm typecheck` | APROVADO |
| `pnpm test:unit` | APROVADO · 14 testes |
| `pnpm test` | APROVADO · 52 testes em Chromium, Edge, Firefox e WebKit |
| `SAINTS_TEST_PRODUCTION=1 pnpm test:auth` | APROVADO · 11 testes com Supabase simulado |
| `SAINTS_TEST_PRODUCTION=1 pnpm test:gemini` | APROVADO · 2 testes com streaming e 2 com a consulta de progresso, provedor simulado |
| `node --test --test-concurrency=1 supabase/tests/*.test.mjs` | APROVADO · 2 suítes. Isolamento, avaliação vinculada, deduplicação e reserva mensal |
| `uv run --locked --directory backend python -m pytest -q` | APROVADO · 10 testes em Python 3.12 |
| Ruff, Bandit, pip-audit, `pnpm audit --prod` e Gitleaks | APROVADO · As auditorias de dependências não apontaram alertas e a varredura do histórico, do estágio e do bundle saiu limpa |

As verificações de navegador incluem emulação. A qualidade de respostas de um modelo hospedado, as cotas efetivas da conta, o uso de memória no Supabase hospedado e a experiência em aparelhos físicos aguardam homologação. O provedor simulado cobre contrato e fluxo de interface.

## Dependências e continuidade

As skills de arquitetura, frontend, design system, segurança e testes da Saints foram reutilizadas. Nenhuma nova dependência foi instalada no produto. O próximo trabalho de agentes, automações, documentos e avaliação comportamental com o provedor real está delimitado em [Arquitetura](AI_ARCHITECTURE.md). Atualize o [progresso](AI_PROGRESS.md) a cada marco.
