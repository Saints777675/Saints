# Saints exclusiva para Estética Automotiva

A página de Estética Automotiva explica os problemas atendidos, o caminho do orçamento ao retorno e a rotina de dono e recepção. O visitante chega por **Soluções → Estética Automotiva** e encontra opções de cadastro e login ao final. O WhatsApp apresenta uma mensagem sobre as necessidades do estúdio.

O painel mostra Hoje, Agenda, Orçamentos, Clientes e veículos e Configurações. Foram retirados Funil, Minha Empresa, demonstração empresarial e páginas de marketing da oferta anterior. Os caminhos antigos redirecionam para a experiência atual. Foram preservados o CRM compartilhado, os dados existentes, o código necessário à futura IA automotiva e a operação interna da equipe Saints.

A migration `20261219190000_automotive_workspace_default.sql` ativa Estética Automotiva como padrão para novas organizações. Espaços legados sem segmento aguardam ativação pela equipe Saints. A migration aguarda aplicação em ambiente autorizado.

Arquivos principais da interface incluem `src/app/estetica-automotiva/page.tsx`, `src/components/marketing/SiteHeader.tsx`, `src/app/app/layout.tsx`, `src/features/workspace/WorkspaceNav.tsx` e `src/features/workspace/Settings.tsx`. O acesso aos caminhos antigos é tratado em `src/proxy.ts`.

## Validação local

- Passaram os builds público e autenticado, 47 testes unitários e 19 testes de banco. A migração foi exercitada no PostgreSQL embarcado.
- Passaram 12 cenários públicos no Playwright, com Soluções e ações de cadastro e login conferidas em 390 e 1440 px em Chrome, Edge, Firefox e WebKit.
- A jornada com o segmento automático passou em 390 e 1440 px. Cobriu orçamento, decisão pública, reserva, operação do box e retorno. Também verificou o menu exclusivo do estúdio.
- Os sete cenários autenticados do estúdio passaram, incluindo agenda, clientes e veículos, catálogo, acesso e operação diária. Os formulários de orçamento dos testes foram atualizados para usar a experiência automotiva.
- A suíte de interface da entrega acompanha o produto automotivo. As suítes da antiga interface de IA e Atendimento saíram do fluxo obrigatório da CI. A cobertura de regras de negócio e isolamento continua nos testes de unidade e banco.
- A prévia local tem página pública e painel autenticado com dados de demonstração.
