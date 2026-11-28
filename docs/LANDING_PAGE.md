# Saints · Entrega 2

A página institucional está em `/`. A bancada preserva a navegação e os exemplos da Entrega 1 em `/design-system`. A landing reutiliza a assinatura Saints, a paleta e os botões do Design System. O hero usa o motivo Órbita em WebP sobre um grid discreto, com dimensões reservadas para o grafismo.

A prévia local alterna entre visão geral, CRM, automações e Saints AI. Os exemplos são fictícios. Recursos, segmentos, etapas previstas, cinco planos ilustrativos, perguntas frequentes e rodapé completam a página. Os botões de acesso explicam a disponibilidade e oferecem a demonstração. O rodapé informa o estado do contato e das políticas. A abertura de contas pertence à Entrega 3. A implementação de planos, políticas e documentação pública pertence à Entrega 8. A prévia local inclui metadados de título e descrição e está marcada para não indexação.

## Verificação

- `pnpm lint`, `pnpm typecheck` e `pnpm build` passaram. As duas páginas foram pré-renderizadas.
- `pnpm test --reporter=line` passou com 16 testes em Chrome, Edge, Firefox e WebKit no Windows. A suíte verificou as duas páginas, 11 larguras de 320 a 2560 px, navegação do menu móvel, links internos, troca de vistas, perguntas frequentes e foco ao fechar avisos.
- O axe retornou zero violações nas páginas testadas em 390 e 1440 px. Safari em hardware Apple e leitura assistiva manual permanecem sem verificação.
- Uma navegação local no Chromium, com viewport de 390 × 844, build de produção e sem limitação de rede ou CPU, registrou LCP de 756 ms e 326.324 bytes transferidos em recursos. O resultado é uma amostra de laboratório.

[Captura desktop](design/landing-1440.png) · [Captura mobile](design/landing-390.png)
