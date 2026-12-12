# Fundação visual · Entrega 1

O workspace da 06.1 reaproveita botões, controles e tokens para Command, criação, notificações e preferências. O diálogo nativo gerencia foco modal e Escape. O acionador restaura foco e a paleta aceita setas, Enter, Ctrl+K e Cmd+K. A primeira resposta visual é imediata. Os controles principais mantêm 44 px de área de toque, com texto acessível quando um rótulo visual é ocultado no celular. [Relatório 06.1](archive/STAGE_06_01_REPORT.md)

A assinatura tipográfica Saints e o estudo Órbita usam dois anéis em planos diferentes. A bancada adota o espaço negativo e as linhas estruturais da referência Vercel. A imagem é original, gerada para o projeto, e entregue como WebP estático de 27.626 bytes. Os subconjuntos latinos de Geist Sans e Geist Mono são servidos localmente e somam 52.528 bytes. [Licença e cobertura da Geist Mono](https://fontsource.org/fonts/geist-mono/about)

## Tokens e componentes

A fonte de cores é [palette.json](../src/styles/palette.json). A página injeta os valores como propriedades CSS e a biblioteca usa o mesmo arquivo para mostrar e copiar os códigos. Texto comum usa `primary` ou `secondary`. Os papéis de superfície, borda decorativa e foco são distintos. As [medidas de contraste](MASTER_PLAN.md) orientam as combinações. O [estilo compartilhado](../src/styles/foundation.css) reúne o grid de 4, 8 e 12 colunas, os espaçamentos de 4 a 128 px, títulos fluidos e transições de 150 ms. A preferência por movimento reduzido elimina as transições.

Os botões primário e secundário, botão de ícone, campo com ajuda e erro, checkbox, indicador de estado e diálogo compõem o fluxo de criação de uma amostra. O diálogo usa a modalidade nativa, foco inicial no campo e retorno ao acionador. Durante a confirmação, o botão anuncia carregamento e bloqueia novo envio. Salvar atualiza apenas a memória da página. As abas de tokens aceitam setas, Home e End. As cores podem ser copiadas ao clicar.

## Validação da versão local

Tipos, lint e build de produção passaram. O Playwright executou oito testes em Chrome for Testing, Edge, Firefox e WebKit. Foram exercitadas onze larguras, de 320 a 2560 px, teclado, foco, diálogos, validação vazia, confirmação local, redução de movimento e ausência de overflow horizontal. O axe verificou a página em 390 e 1440 px e o diálogo com o campo preenchido. O WebKit foi testado no Windows. Safari em hardware Apple e leitura assistiva manual permanecem sem medição.

A inspeção renderizada revelou uma requisição de favicon ausente e os testes mostraram que o WebKit precisava de foco explícito no acionador. Ambas as correções passaram no novo ciclo. [Captura desktop](design/fundacao-1440.png) · [Captura mobile](design/fundacao-390.png)

Em uma navegação local com Chromium, viewport 390 × 844, build de produção e sem limitação de CPU ou rede, o observador de LCP mediu 684 ms e os recursos registrados somaram 323.209 bytes transferidos. Trata-se de uma amostra de laboratório. A avaliação de campo aguarda uso real.

A revisão visual com o JPEG foi realizada. A sincronização com o arquivo Figma permanece pendente após o limite de leitura registrado na auditoria. A landing page corresponde à Entrega 2 e aguarda aprovação.
