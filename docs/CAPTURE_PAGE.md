# Página Expressa de Captação

Abra **Minha Empresa** e salve os dados do negócio. Use **Visualizar prévia privada** para conferir o modelo. **Aprovar dados da página** guarda uma cópia da revisão salva. **Publicar página** exige essa aprovação e um WhatsApp válido em formato internacional. A mensagem inicial é opcional. [Formato do link do WhatsApp](https://faq.whatsapp.com/5913398998672934/)

As páginas ficam em `/p/<slug>`. A retirada bloqueia a leitura pública, e uma nova publicação usa o mesmo endereço. Rascunhos e aprovações seguintes ficam no workspace até a publicação. O link público pode ser aberto sem conta. Prévia privada, administração e contadores exigem associação à organização.

## Dados e segurança

- A migration `20261216150000_capture_pages.sql` usa a coluna `location` de Minha Empresa e a cria apenas se ainda estiver ausente. Na integração com Respostas Rápidas, mantenha a ordem cronológica das migrations para que a já publicada preceda esta. A atualização dos dados de contato continua restrita a proprietário e administrador.
- Os dados aprovados são nome, serviços, horários, localização, WhatsApp e mensagem inicial. A cópia publicada fica separada. A rotina de publicação valida permissões e revisões, guarda a autoria e a data e mantém o slug estável. A função pública devolve os seis campos da cópia no ar. Campos vazios ficam de fora da apresentação.
- Com a tabela do item 1 disponível, **Importar da prévia do prospect** traz apenas campos revisados que não vieram do simulador. A importação preenche o formulário. Salvar, aprovar e publicar são etapas explícitas.
- A rota pública é dinâmica, com CSP por nonce, `no-store`, `noindex` em cabeçalho e metadados e exclusão do sitemap. Em produção indexável, a rota continua rastreável para que os buscadores possam ler o `noindex`. O `canIndex()` continua determinando as regras gerais de ambiente. [Regras de noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)
- O evento é enviado em primeira parte. A visita conta quando a página fica visível e o clique conta quando o botão é acionado. A gravação usa `SAINTS_CAPTURE_METRICS_SERVICE_KEY` no servidor e agrega somente página, dia no fuso da organização, visitas e cliques. O endpoint exige a origem configurada, aplica limites de 600 eventos por minuto para a origem e 90 por slug em cada processo e ignora robôs conhecidos. Os números representam eventos registrados, sujeitos ao funcionamento de JavaScript, bloqueadores e filtros de robôs.

As telas e o contrato ficam em `src/features/capture`. `BusinessProfileForm.tsx` e `Settings.tsx` conectam a funcionalidade a Minha Empresa. `src/server/modules/organizations/capture.ts` concentra leitura, publicação e contagem. A rota pública fica em `src/app/p/[slug]`, a coleta em `src/app/api/v1/capture` e os cabeçalhos em `src/proxy.ts`.

## Validação local

- `pnpm lint`, `pnpm typecheck` e `pnpm build` passaram. `pnpm test:unit` passou com 25 verificações e `pnpm test:db` com quatro, incluindo isolamento entre duas organizações no PostgreSQL embarcado.
- `pnpm test:auth` passou com 23 casos, incluindo `pnpm smoke:preview http://127.0.0.1:3183`. A suíte usa build de produção, dados fictícios e um provedor Supabase simulado. O fluxo verificou a prévia privada, publicação sem login, retirada com HTTP 404, republicação no mesmo endereço e contagem separada. O WhatsApp teve o endereço verificado e a navegação interceptada pelo teste.
- `pnpm exec playwright test tests/landing.spec.ts tests/workspace.spec.ts --project Chrome` passou com 11 casos. A página pública foi testada por teclado, axe e rolagem em 390, 768 e 1440 px.

| Largura emulada | HTML transferido | Transferência total | DOM pronto |
| --- | ---: | ---: | ---: |
| 390 px | 3.411 B | 190.462 B | 43 ms |
| 768 px | 3.416 B | 190.467 B | 37 ms |
| 1440 px | 3.416 B | 190.467 B | 36 ms |

Medições do Chromium em loopback com build de produção e um contexto novo por largura. São resultados de laboratório. A revisão também verificou contraste e rolagem no painel e na prévia privada a 390, 768 e 1440 px.

## Pendências de homologação

A página piloto precisa de ambiente autorizado, da migration aplicada nele e de um teste no celular com número e mensagem inicial autorizados. Verifique também se uma visita e um clique incrementam os respectivos totais com as credenciais de medição do ambiente. A leitura manual com leitor de tela fica para homologação. A oferta de site próprio com IA depende de o canal estar integrado e homologado.
