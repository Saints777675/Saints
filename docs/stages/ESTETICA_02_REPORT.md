# Etapa 02 · Site comercial de Estética Automotiva

## Entrega

A home integra os cards **Estética Automotiva** e **Próximos segmentos** à seção **Soluções por segmento**. Os exemplos de negócios existentes continuam disponíveis na seção. A configuração única mantém os estados `piloto`, `lançado` e `em breve`. Home, menu e sitemap usam as mesmas rotas do catálogo.

A rota `/estetica-automotiva` usa o cabeçalho, o rodapé, os controles de cookies e os tokens da home. A página descreve o envio do link de orçamento, a decisão sem conta e a agenda por box com retorno manual. O botão usa o número configurado na marca e abre o WhatsApp com uma mensagem de interesse pronta para revisão.

## Arquivos e decisões

| Área | Arquivos |
| --- | --- |
| Páginas | `src/app/page.tsx`, `src/app/estetica-automotiva/page.tsx`, `src/features/public/PublicDestination.tsx` |
| Componentes | `src/components/marketing/MarketingFrame.tsx`, `SegmentCards.tsx` e `SiteHeader.tsx` |
| Configuração | `src/config/segments.ts`, `landing.ts`, `brand.ts` e `site.ts` |
| Estilos e testes | `src/styles/landing.css` e `tests/landing.spec.ts` |

O menu mantém o destino geral `/solutions` e dá acesso direto ao piloto. A navegação desktop usa uma lista expansível acionada por teclado. No celular, o segmento aparece abaixo de Soluções no menu móvel. O sitemap mantém a exigência existente de origem HTTPS e ativação explícita de indexação no perfil de produção.

A entrega usa as dependências existentes e tem escopo de marketing, sem migrations. A área de demonstração usa texto até que haja capturas reais. As referências `01_home_solucoes_por_segmento.png` e `02_pagina_estetica_automotiva.png` não foram encontradas nas pastas locais consultadas. A direção visual seguiu as superfícies, a tipografia e os componentes da Saints.

## Verificação local

- `pnpm typecheck`, `pnpm lint` e `pnpm build` passaram. `pnpm test:unit` passou com 38 testes.
- `pnpm test` passou com 64 cenários públicos em Chrome, Edge, Firefox e WebKit. Após alinhar a assinatura do cabeçalho do segmento à home, `pnpm test tests/landing.spec.ts` passou novamente com 32 cenários no build final.
- Os testes verificaram a seção, a navegação, o título, a descrição, o teclado, o foco, o layout a 390 e 1440 px, a altura mínima de 44 px do botão e o destino exato do WhatsApp com a mensagem codificada. O teste interceptou a navegação externa. O axe não registrou violações nos cenários do Chromium.
- A inspeção renderizada conferiu a fonte Geist carregada, os cards e a assinatura. A revisão de `apple-design` aplicou à web os princípios de hierarquia, legibilidade, área de toque e foco. As referências locais de acessibilidade, layout, tipografia, cor e botões orientaram a inspeção junto ao design system da Saints.
- A função de sitemap retornou a rota uma vez em uma configuração de produção simulada com indexação habilitada e preservou o sitemap vazio no perfil local.

### Desempenho da home

Comparação em Chromium headless, com build de produção servido em loopback, sete navegações medidas com cache frio por largura e por versão, após uma navegação de aquecimento. Medianas obtidas com PerformanceObserver e Resource Timing, sem limitação artificial de rede ou CPU.

| Largura | LCP antes → depois | CLS antes → depois | Transferência antes → depois | Requisições |
| --- | --- | --- | --- | --- |
| 390 px | 96 → 96 ms | 0 → 0 | 238.369 → 239.686 bytes | 16 → 16 |
| 1440 px | 96 → 116 ms | 0 → 0 | 250.962 → 252.285 bytes | 16 → 16 |

A home manteve as dimensões do grafismo e as variantes de imagem existentes. O aumento mediano de transferência ficou abaixo de 0,6%. A medição é de laboratório local. Desempenho em rede real e dispositivos físicos permanece pendente.
