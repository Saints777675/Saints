# Saints

A landing page está em `/`, o workspace de demonstração em `/demo` e o Design System em `/design-system`. A demonstração abre em português e dispensa variáveis de ambiente. A área privada usa Supabase Auth e salva modelos de CRM por organização.

## Executar

Com Node.js 24 e pnpm 11, execute `pnpm install --frozen-lockfile` e `pnpm dev`. Abra o endereço local indicado no terminal. Para validar a versão de produção, execute `pnpm lint`, `pnpm typecheck` e `pnpm build`. Para os testes de navegador, instale os motores com `pnpm exec playwright install chromium firefox webkit`, disponibilize o Edge e execute `pnpm test`.

Consulte o [relatório da landing page](docs/LANDING_PAGE.md), o [Design System](docs/DESIGN_SYSTEM.md), o [plano do produto](docs/MASTER_PLAN.md) e as [diretrizes para agentes](AGENTS.md). O [Codex Smart Router](tools/codex-smart-router/README.md) é uma ferramenta local de desenvolvimento independente do aplicativo.

Consulte a [arquitetura do backend e o mapa de navegação](docs/BACKEND_ARCHITECTURE.md) e o [relatório de validação local](docs/MVP.md). Execute `pnpm test:auth` para a integração com provedor simulado, `pnpm test:db` para as migrations no PostgreSQL embarcado e `pnpm test:unit` para os contratos e simulações.

As rotinas para validar a configuração e verificar uma prévia estão em [Homologação](docs/HOMOLOGACAO.md).
