# Saints

A página inicial está em `/`. O botão **Entrar** abre o painel em `/app`, e a rota antiga `/login` redireciona para o mesmo destino. A prévia demonstrativa usa dados fictícios. As integrações autenticadas do workspace usam Supabase Auth e dados associados à organização.

## Executar

Com Node.js 24 e pnpm 11, execute `pnpm install --frozen-lockfile` e `pnpm dev`. Abra o endereço local indicado no terminal. Para validar a versão de produção, execute `pnpm lint`, `pnpm typecheck` e `pnpm build`. Para os testes de navegador, instale os motores com `pnpm exec playwright install chromium firefox webkit`, disponibilize o Edge e execute `pnpm test`.

No Windows, a [execução local contínua](docs/EXECUCAO_LOCAL.md) mantém a versão de produção em `http://localhost:3000` e recupera o site e a Saints IA se um serviço parar.

Consulte o [relatório da landing page](docs/LANDING_PAGE.md), o [Design System](docs/DESIGN_SYSTEM.md), o [plano do produto](docs/MASTER_PLAN.md) e as [diretrizes para agentes](AGENTS.md). O [Codex Smart Router](tools/codex-smart-router/README.md) é uma ferramenta local de desenvolvimento independente do aplicativo.

Consulte a [arquitetura do backend e o mapa de navegação](docs/BACKEND_ARCHITECTURE.md) e o [relatório de validação local](docs/MVP.md). Execute `pnpm test:auth` para a integração com provedor simulado, `pnpm test:db` para as migrations no PostgreSQL embarcado e `pnpm test:unit` para os contratos e simulações.

Para iniciar o chat local com Gemini, consulte o [guia da Saints IA](docs/SAINTS_AI.md). O serviço FastAPI roda em loopback e usa o login da Saints.

As rotinas para validar a configuração e verificar uma prévia estão em [Homologação](docs/HOMOLOGACAO.md).
