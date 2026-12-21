# Etapa 1 — Diagnóstico e proteção da estética automotiva

A referência desta etapa é a versão automotiva do commit `c7ff757`. A Saints continua com uma aplicação e uma marca. O trabalho local estabelece a cobertura que deve acompanhar a futura configuração multissetor.

## Inventário e evidência

| Área | Implementação atual | Cobertura e limite |
| --- | --- | --- |
| Acesso e organizações | `src/lib/auth.ts` usa a identidade do estúdio aberto. `src/proxy.ts` redireciona login, cadastro e convites ao painel. `src/server/modules/organizations/access.ts` consulta vínculos e papéis pelo cliente de dados. | A demonstração tem um usuário e uma organização fixos. Bancos de teste com contas distintas exercitam as políticas RLS. A aplicação autenticada precisa de homologação própria. |
| Persistência | `src/server/open-studio/runtime.ts` mantém mapas por processo, inicializados com exemplos. Um novo processo volta aos dados iniciais. A arquitetura anterior usa PostgreSQL e migrations em `supabase/migrations/`. | A prévia permite gravar e reler no mesmo processo. Nenhum ambiente remoto foi consultado para confirmar migrations ou dados persistentes. |
| Clientes e veículos | `Contacts.tsx`, `CustomerVehicles.tsx`, `commercial.ts` e `customer_assets`. Cadastro, edição de contato, vínculo, busca por nome, telefone e placa. | Playwright verifica listagem, busca e vínculo. `customer-assets.test.mjs` cobre normalização, unicidade, integridade do vínculo e isolamento. |
| Orçamentos | `StudioQuoteEditor.tsx`, `StudioQuoteShare.tsx`, `studio-quotes.ts` e `/o/[token]`. Itens, cálculo em centavos, validade, envio, versões e decisão pública. | Jornada local exercita criação, cópia e aprovação. `studio-quotes.test.mjs` cobre decisão única, expiração, totais e isolamento. Compartilhamento gera link para ação manual. |
| Agenda | `AgendaWorkspace.tsx` e `src/server/modules/agenda/reservations.ts`. Dia, Semana, reservas, bloqueios, remarcação, cancelamento e duração em dias. | Jornada local verifica reserva confirmada em Dia e Semana. `resource-reservations.test.mjs` cobre conflitos, estados e isolamento. |
| Hoje e retornos | `StudioTodayWorkspace.tsx`, `StudioReturnsPanel.tsx` e `studio-today.ts`. Chegada, execução, pronto, entrega, manutenção e contato manual. | Jornada local verifica entrega, retorno e histórico do veículo. `studio-operations-returns.test.mjs` cobre restrições de transição e isolamento. |
| Configurações | `StudioCatalogSettings.tsx`, `catalog.ts` e `studio-access.ts`. Preço, duração, boxes, equipe e papéis. | Prévia cadastra box. `organization-catalog.test.mjs` e `studio-access.test.mjs` cobrem cadastros ativos, histórico, convites, papéis e revogação no banco. Convites autenticados dependem da próxima etapa. |
| Saints IA | `OperationalAssistantPanel.tsx` e `src/server/modules/assistant/`. Consulta, proposta de alteração, confirmação, auditoria, WhatsApp e mídia. | A prévia exercita as quatro abas, uma consulta da agenda e uma mudança de preço que só é gravada após confirmação. `saints-ai-operations.test.mjs` cobre papéis, auditoria e isolamento no banco. Provedores externos e sessão real ficam sem homologação. |
| Site e navegação | `src/app/page.tsx`, `/estetica-automotiva`, `src/proxy.ts` e `WorkspaceNav.tsx`. | `automotive-only.spec.ts` cobre páginas, acesso ao painel e redirecionamentos em 390 e 1440 px. |
| Complementos | `StudioGoogleMapsReviewCard.tsx`, `pilot-metrics.ts` e serviços de avaliações. | Testes de banco cobrem regras de avaliações e métricas. Serviços externos e painel interno hospedado ficam sem homologação. |

## Proteção para as próximas etapas

Na demonstração, o convite de equipe cria um registro temporário, a revogação simulada retorna `false` e a verificação de operador Saints retorna `false`. Essas diferenças afetam a validação de equipe e métricas internas na interface. Os contratos e os testes de banco dessas áreas devem acompanhar a restauração do acesso autenticado.

- Manter a jornada `tests/studio-preview.spec.ts` com dados fictícios e os testes de banco. Usar a suíte autenticada existente como referência para restabelecer cadastro, login e organizações.
- Preservar links de orçamento já emitidos e contratos de cliente, veículo e reserva ao evoluir persistência. Confirmar vínculos, tipos de ação e estados por organização antes de generalizar rótulos ou módulos.
- Separar o ambiente de demonstração da autenticação com dados persistentes. Validar dois negócios, papéis e revogação pela interface e API antes de homologar acesso real.
- Conferir migrations aplicadas por ambiente antes de planejar qualquer atualização remota. As migrations locais existentes foram exercitadas pelo PostgreSQL embarcado.

## Execução

Use `pnpm build` antes de `pnpm test`. A jornada com gravação roda no Chrome porque os navegadores compartilham os dados fictícios do servidor de teste. Os testes de leitura continuam na matriz de navegadores.

| Comando | Resultado |
| --- | --- |
| `pnpm.cmd build`, `pnpm.cmd typecheck` e `pnpm.cmd lint` | Aprovados. |
| `pnpm.cmd test:unit` | 55 aprovados. |
| `pnpm.cmd test:db` | 20 aprovados em PostgreSQL embarcado. |
| `pnpm.cmd test` | 17 aprovados e 3 repetições da jornada de escrita ignoradas intencionalmente nos demais navegadores. |
| `pnpm.cmd test tests/studio-preview.spec.ts --project Chrome` | 2 aprovados após incluir a confirmação de preço pela IA. |
| `pnpm.cmd test:auth --max-failures 1` | 1 falha e 7 cenários não executados. Com build `.next-auth` e provedor simulado, `agenda.spec.ts:26` esperou 180 s pelo campo “Nome do seu espaço”. A requisição a `/auth/confirm` retornou HTTP 307 para `/app`, que abre o estúdio fixo. As tentativas anteriores encontraram porta ocupada, servidor de desenvolvimento concorrente ou ausência do build de autenticação. A suíte foi preservada para a Etapa 2. |
| Inspeção local em Chromium | Dois tamanhos (390 e 1440 px), oito rotas em cada tamanho. Nenhuma rolagem horizontal e zero violações detectadas pelo Axe nos estados iniciais da home, da página do segmento e dos seis módulos. |

Alterações restritas aos testes e à documentação. A regressão usa dados fictícios, busca por teclado, rejeita uma placa duplicada, aprova um orçamento no celular, verifica a rejeição da segunda decisão, confirma a reserva e percorre atendimento e retorno. As verificações de expiração, conflito, catálogo inativo e isolamento usam os testes de banco já existentes. Nenhuma migration nova foi necessária.
