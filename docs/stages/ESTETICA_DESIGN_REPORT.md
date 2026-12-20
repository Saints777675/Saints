# Saints · Estética Automotiva

A home e a página de Estética Automotiva usam o cabeçalho e o rodapé de MarketingFrame. MotionSurface acompanha o cursor e a posição da parede KineticStudioWall. StudioBentoShowcase utiliza exemplos fictícios. Os atalhos abrem orçamentos e configurações. O painel existente usa o estúdio local de demonstração e destaca a seção ativa.

Validação local com pnpm.cmd typecheck, lint, build, test:unit (55 aprovados) e test (12 aprovados). O Axe da home em Chromium passou após remover o segundo observador de entrada e manter a opacidade do texto. Em 390 e 1440 px, a largura da home e de Hoje coincidiu com a janela. Enter e espaço acionaram os seletores e o FAQ. Movimento reduzido resultou em zero animações ativas na home.

Contraste calculado em sRGB para pares sólidos. Branco sobre #090A0D alcança 19,80:1. O texto #363B46 sobre branco alcança 11,22:1. O texto #AEB4C0 sobre #0E1014 alcança 9,15:1. Os cálculos não cobrem todos os gradientes.

Escopo local sem migrations ou publicação. A criação de camadas no Figma depende da autorização de escrita e do fileKey.

## Painel do estúdio e Saints IA

Frame.tsx e workspace.css estendem a marca cromada, as superfícies escuras e a seleção branca a Hoje, Agenda, Orçamentos, Clientes e veículos, Saints IA e Configurações. CommercialPage.tsx e StudioReturnsPanel.tsx ajustam a navegação e os textos do estúdio. OperationalAssistantPanel.tsx, saints-ai-ops.css e saints-chat.css aplicam a mesma hierarquia às abas, ao histórico e aos controles da IA.

- Passaram pnpm.cmd typecheck, pnpm.cmd lint, pnpm.cmd build, pnpm.cmd test:unit (55 testes) e pnpm.cmd test (12 testes).
- Playwright em 390 e 1440 px com dados de demonstração. Os seis módulos e as quatro abas da IA ficaram sem rolagem horizontal, com movimento reduzido e fechamento do histórico por Escape. Axe encontrou zero violações nas telas iniciais dos seis módulos em desktop.
- Na prévia local da porta 3242, a consulta da lista de clientes retornou HTTP 403 na API commercial. Os retornos apareceram. A listagem preenchida e os provedores externos da IA ficam sem homologação. Nenhuma alteração de permissões, banco ou implantação.
