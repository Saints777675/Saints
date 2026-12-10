# Relatório da Etapa 06.1

Base `d7b71f7`, branch local `codex/stage-06-01-foundation`. O [planejamento mestre](../SAINTS_BUSINESS_EXPERIENCE.md) foi concluído e preservado. Esta etapa implementa os fluxos existentes. A Etapa 06.2 permanece planejada.

## Entrega e aceite

| Item | Local | Prévia com Supabase hospedado | Evidência ou limite |
| --- | --- | --- | --- |
| Saints Command e navegação, atalhos e busca | APROVADO | Busca BLOQUEADA até a migration | `WorkspaceTools`, `command-catalog`, `WorkspaceNav`, API de experiência. Foco, Escape, navegação e busca com nomes acentuados cobertos por E2E. |
| Quick Create e contexto do workspace | APROVADO | Cadastro existente compatível. Deduplicação depende da migration | Reutiliza `BudgetStart` e `OpportunityBoard`. Workspace ativo revalidado. Banco testa unicidade por organização e modelo. |
| Favoritos, recentes, filtro, sidebar e preferências | APROVADO | BLOQUEADO até a migration | Persistência com RLS, controle de versão, recarga no E2E e ajuste individual por organização. Recentes guardam módulos visitados através do Command. |
| Eventos e notificações comerciais | APROVADO | BLOQUEADO até a migration | Reagendamento e desfechos do CRM geram eventos transacionais. Uma notificação por evento e titular. Leitura individual ou em lote e filtro. |
| Onboarding, modelos e IA contextual | APROVADO localmente | Homologação completa NÃO EXECUTADA | Configuração adiada com inserção idempotente. O CRM reutiliza templates e encaminha a oportunidade autorizada ao compositor da IA já existente. |
| Responsividade e acessibilidade | APROVADO em laboratório | Aparelhos físicos NÃO EXECUTADO | E2E na aplicação com dados fictícios em 390, 768 e 1440 px. Verificação axe no diálogo. |

## Achados e correções

| Severidade | Evidência e causa | Efeito da correção e verificação |
| --- | --- | --- |
| P1 · disponibilidade da IA | A execução progressiva alocava espaço antes da cota por conta em `backend/app/progress.py`. | Admissão antes da alocação, limite de resultados por conta e liberação no encerramento. O teste progressivo verifica que uma segunda requisição rejeitada não ocupa nova posição. |
| P1 · onboarding concorrente | A primeira implementação de adiar personalização consultava a base e reaproveitava o caminho de atualização. | O fluxo usa somente inserção. Um workspace já existente é aberto em caso de conflito. |
| P2 · contexto de organização | Links do frame descartavam o `organization` presente em links diretos. A criação de modelos podia oferecer outra organização. | Navegação, breadcrumbs e criação mantêm o escopo ativo e o servidor confere a associação. O E2E alterna entre proprietário e somente leitura. |
| P2 · privacidade da busca | Termo comercial na URL poderia entrar em logs de acesso. | POST autenticado com JSON limitado, mesma origem e cache `private, no-store`. Testes cobrem organização distinta e acesso anônimo no banco. |
| P3 · preferências antigas | O armazenamento aceita objetos e a leitura exigia a forma exata da interface. | Leitura recupera os padrões e preserva a revisão para salvar sobre a preferência anterior com controle concorrente. |

## Banco, validação e publicação

- Migration `20261204121808_workspace_experience.sql`. Adiciona preferências, notificações, chave de criação e busca invocadora. Cria índices para timeline, leitura e deduplicação. O teste aplica a migration sobre o esquema anterior no PGlite. O checkout não tinha o Supabase CLI disponível para gerar o arquivo, e o prefixo UTC segue a convenção versionada existente.
- A consulta em leitura ao Supabase hospedado mostrou seis migrations até `crm_pilot_workflow`. A execução da nova migration depende da autorização específica para esse ambiente. O formulário existente usa a gravação compatível enquanto a migration está ausente. Nenhum dado ou credencial entra na distribuição.
- A leitura do CI mostrou sucesso no commit publicado `d7b71f7`, [execução 47242255609](https://github.com/Saints777675/Saints/actions/runs/47242255609). Para a branch 06.1, os testes foram executados localmente. O protocolo pede autorização separada para push e merge.
- Verificação local do candidato. Lint, tipagem e build passaram. Playwright passou 52 cenários públicos e de demonstração em quatro motores e 12 de autenticação com fixtures na aplicação compilada. Também passaram 14 testes unitários do frontend, 2 suítes de banco, 17 testes Python, Ruff e Bandit. O fluxo autenticado incluiu Command, orçamento, preferência, notificação, usuário de outra organização e troca para workspace de consulta.
- Busca começa por escopo e correspondência parcial normalizada. Sem dados de campo para estimar ganho, latência de produção e carga alta ficam para homologação. A instrumentação de navegador e a revisão de código foram feitas em laboratório.
- Ações em massa, personalização de colunas, rascunhos persistidos com dados de clientes, categorias sem eventos reais e criação de recursos ainda inexistentes continuam pendentes. Edição de pedidos usa o controle de revisão existente. O contexto da IA continua por seleção e confirmação, sem novas ferramentas de escrita autônoma.
