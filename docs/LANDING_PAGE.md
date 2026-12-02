# Saints · Entrega 2

A página institucional está em `/`. A bancada preserva a navegação e os exemplos da Entrega 1 em `/design-system`. A landing reutiliza a paleta e os botões do Design System. Desde 1º de dezembro de 2026, o S de cromo polido escolhido pelo fundador aparece no cabeçalho, no grafismo principal e no rodapé. A arte principal fica sobre o grid e usa WebP de 19.544 bytes no desktop e 6.952 bytes nas telas menores. O símbolo da assinatura tem 960 bytes.

A prévia local alterna entre visão geral, CRM, automações e Saints AI. Os exemplos são fictícios. Recursos, segmentos, etapas previstas, cinco planos ilustrativos, perguntas frequentes e rodapé completam a página. Os botões de acesso explicam a disponibilidade e oferecem a demonstração. O rodapé informa o estado do contato e das políticas. A abertura de contas pertence à Entrega 3. A implementação de planos, políticas e documentação pública pertence à Entrega 8. A prévia local inclui metadados de título e descrição e está marcada para não indexação.

## Verificação

O símbolo do cabeçalho ocupa 36 px dentro do link de pelo menos 44 × 44 px. O brilho adicional se aplica apenas ao símbolo desse link.

Os blocos abaixo da primeira tela aparecem durante a rolagem com uma transição de 420 ms. Um único observador acompanha a entrada de cada bloco e deixa de observá-lo depois. Itens com foco pelo teclado aparecem imediatamente. O conteúdo permanece legível em impressão, com movimento reduzido e sem JavaScript.

Em 2 de dezembro, passaram `pnpm lint`, `pnpm typecheck`, `pnpm build` e os 20 testes de `tests/landing.spec.ts` em Chrome, Edge, Firefox e WebKit no Windows. A suíte cobriu 11 larguras emuladas, de 320 a 2560 px, e a captura móvel em 390 px foi inspecionada visualmente.

- O cabeçalho com o S sem texto passou em lint, tipagem, build e 12 testes em Chrome, Edge, Firefox e WebKit. A suíte verificou o nome acessível do link, a área de toque e a assinatura do rodapé.
- A revisão do S cromado passou em lint, tipagem, build e 12 testes da página inicial em Chrome, Edge, Firefox e WebKit. As verificações cobriram 11 larguras de 320 a 2560 px, carregamento das imagens e acessibilidade com axe em 390 e 1440 px. A inspeção visual foi emulada no Chromium.

- `pnpm lint`, `pnpm typecheck` e `pnpm build` passaram. As duas páginas foram pré-renderizadas.
- `pnpm test --reporter=line` passou com 16 testes em Chrome, Edge, Firefox e WebKit no Windows. A suíte verificou as duas páginas, 11 larguras de 320 a 2560 px, navegação do menu móvel, links internos, troca de vistas, perguntas frequentes e foco ao fechar avisos.
- O axe retornou zero violações nas páginas testadas em 390 e 1440 px. Safari em hardware Apple e leitura assistiva manual permanecem sem verificação.
- Uma navegação local no Chromium, com viewport de 390 × 844, build de produção e sem limitação de rede ou CPU, registrou LCP de 756 ms e 326.324 bytes transferidos em recursos. O resultado é uma amostra de laboratório.

[Captura desktop da Entrega 2](design/landing-1440.png) · [Captura mobile da Entrega 2](design/landing-390.png)
