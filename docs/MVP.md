# Saints · MVP demonstrativo

## Contraste da prévia local · 31 de dezembro de 2026

A política CSP bloqueava o `style` inline do elemento `html`; por isso, `--white`, `--primary` e outras variáveis não chegavam aos controles. O estado ativo tinha texto escuro e fundo transparente. Os tokens foram movidos para `foundation.css` e testados contra `palette.json` (90 testes unitários passaram). `pnpm.cmd lint` e `pnpm.cmd build` passaram. Na prévia local compilada com login, o menu selecionado, o dia ativo e a ação Nova reserva aparecem com fundo branco e texto escuro. Foram inspecionadas também Orçamentos, Clientes e veículos, Saints IA e Configurações. A CSP permanece restritiva.

## Acesso direto ao estúdio · 31 de dezembro de 2026

O cadastro provisiona automaticamente o espaço automotivo e abre `/app` no próprio estúdio. O fluxo foi validado no provedor local simulado e em PostgreSQL embarcado; [o relatório de acesso imediato](stages/AUTH_SELF_SERVE_REPORT.md) registra arquivos, comandos e limites. O fundador autorizou a aplicação das 30 migrations pendentes no Supabase hospedado. O histórico remoto agora corresponde às 36 migrations locais. A conta atual, já autenticada, abriu o painel **Hoje** e as demais abas automotivas após atualizar a prévia; operações de gravação reais não foram exercitadas.

## Cadastro e capacidade de autenticação · 31 de dezembro de 2026

O projeto Supabase hospedado foi zerado por solicitação do fundador: 7 usuários excluídos; a conferência posterior mostrou 0 usuários, sessões, espaços, organizações, vínculos e registros comerciais nas tabelas existentes. O projeto continua no plano Free. Em **Authentication > Rate Limits**, os limites por IP foram alterados de 150 para 300 requisições de login/renovação e de 30 para 60 requisições de cadastro a cada 5 minutos; a página recarregada confirmou os valores. Essas taxas não representam a quantidade máxima de usuários cadastrados.

`pnpm test:auth registration-capacity.spec.ts` passou no provedor local simulado, cobrindo cadastro imediato com nome, e-mail e senha, consulta externa de senhas indisponível, saída, aviso para e-mail já cadastrado e nova entrada. Os dados do estúdio são solicitados no onboarding. A verificação no Supabase hospedado após a exclusão ficou restrita às contagens e aos limites, para conservar o projeto sem contas de teste. A indisponibilidade da consulta externa reduz temporariamente a proteção contra senhas vazadas; a validação de tamanho e as regras do Supabase continuam ativas. A tipagem geral permanece bloqueada por três erros TS2367 preexistentes em `WorkspaceTools.tsx`.

## Revisão do workspace em 21 de dezembro de 2026

Um build local iniciado com `SITE_ENVIRONMENT=production`, `SITE_INDEXING_ENABLED=true` e uma origem HTTPS fictícia devolvia `Disallow: /`. Com as rotas de indexação avaliadas por requisição, o mesmo build anunciou a origem HTTPS e listou a página de Estética Automotiva no sitemap. Iniciado por `pnpm preview:local`, devolveu `Disallow: /` e um sitemap vazio. `pnpm smoke:preview` passou nas sete rotas em loopback.

No Windows, passaram `pnpm lint`, `pnpm typecheck`, `pnpm build`, 55 testes unitários, 20 testes de PostgreSQL embarcado, 28 testes do backend Python e sete testes do Smart Router. A suíte pública no Chrome, Edge, Firefox e WebKit passou em 17 cenários, com três omissões previstas do cenário de escrita exclusivo do Chrome. `pnpm test:auth` passou em oito cenários com provedor simulado. A verificação da indexação usou uma origem fictícia e um servidor local.

## Prévia local do painel

A [Etapa 1 da evolução multissetor](stages/SAINTS_GESTAO_01_DIAGNOSTICO.md) registra a jornada automotiva completa na prévia e a cobertura de regras e isolamento em PostgreSQL embarcado.

Após `pnpm build`, execute `pnpm preview:local` para abrir `http://127.0.0.1:3242`. Uma porta diferente pode ser informada como argumento. O comando configura o endereço da prévia com a mesma porta usada pelo Next.js. A divergência entre esses valores causava o HTTP 403 na consulta de Clientes e veículos.

A regressão no Playwright cobre a listagem e a busca por placa, o bloqueio de origem externa, as seis abas e a consulta de agenda pela Saints IA. O cenário de escrita usa dados fictícios no Chrome para cadastrar cliente e box, registrar chegada e aprovar orçamento pelo link público a 390 px. Os testes de PostgreSQL embarcado cobrem separadamente isolamento, reservas, atendimento, retornos, catálogo e regras de orçamento. Os serviços externos ficam fora dessa verificação local.

Passaram o build, o lint, os 55 testes unitários e os 20 testes de banco. A página inicial foi conferida em 390 e 1440 px sem rolagem horizontal.

## Orçamentos do estúdio

Em **Orçamentos**, Dono e Recepção podem criar o rascunho para um cliente com veículo vinculado, adicionar serviços ativos e informar quantidade, preço unitário e validade. **Copiar link** ou **Compartilhar pelo WhatsApp do estúdio** disponibiliza a versão ao cliente. O histórico mostra envio e decisão. No link público, o cliente vê os itens e decide sem conta até o fim do dia de validade no fuso do estúdio.

## Cadastros do estúdio

Em **Configurações**, o Dono acompanha o segmento ativo e gerencia serviços, boxes e equipe. O catálogo aceita duração em horas ou dias, preço base em reais, ordem de exibição dos boxes e desativação com histórico. A Recepção consulta serviços ativos ao criar orçamentos e boxes ativos na **Agenda**. O agendamento por box está previsto nas próximas etapas do piloto.

## Clientes e veículos do estúdio

O cenário local usa o CRM da Saints para cadastrar um cliente, vincular dois veículos e testar as três formas de busca. A validação do banco confirma a unicidade da placa por estúdio e o isolamento das relações. [Relatório da Etapa 04](stages/ESTETICA_04_REPORT.md)

## Acesso ao estúdio de Estética Automotiva

O cenário local verifica entrada direta, convites, permissões de configurações, acesso de suporte registrado e bloqueio após desativação. O navegador usa autenticação simulada e o teste SQL aplica as migrations reais em PostgreSQL embarcado. [Relatório da Etapa 03](stages/ESTETICA_03_REPORT.md)

## Site comercial · Estética Automotiva

A home e a página do piloto foram revisadas no build local a 390 e 1440 px. A suíte pública passou em quatro navegadores. O link do WhatsApp foi validado por navegação interceptada, e a home manteve CLS zero nas medições locais. [Relatório da Etapa 02](stages/ESTETICA_02_REPORT.md)

## Dia 1 · Painel Hoje e primeiros passos

- O Essencial e o Pro compartilham o resumo do workspace ativo. Retornos vencidos ou de hoje usam o fuso da empresa. O orçamento assume a contagem do lead convertido. A lista de orçamentos em aberto exclui arquivados.
- O checklist lê oportunidades e versões gravadas no banco. Uma proposta ou orçamento conta após salvar uma versão comercial completa, com escopo, itens, condições e validade. A primeira versão pode concluir o passo. A prévia do editor e a aprovação do cliente são eventos distintos.
- A seção recolhe quando os três passos estão completos. O servidor recalcula o progresso em cada sessão. Perfis de consulta veem o progresso e os destinos de leitura.
- Mudanças em Hoje, agenda e primeiros passos, links e rótulos dos módulos de CRM e comercial, com cobertura nas suítes de autenticação e workspace. Passaram `pnpm lint`, `pnpm build`, `pnpm typecheck`, 32 testes de `pnpm test:unit` e 10 verificações de `pnpm test:db`.
- Os 21 cenários de autenticação e vendas tiveram resultado aprovado entre a rodada inicial e a reexecução das regressões. Passaram seis cenários de `workspace.spec.ts` no Chromium. O percurso verificou foco, contraste e áreas de toque em 390, 768 e 1440 px, com navegador emulado e dados fictícios. A homologação do fluxo em ambiente hospedado segue pendente.

## Totais no Kanban

- No Essencial, o teste editou uma negociação para R$ 1.490,25, moveu o card por teclado para orçamento e por arraste para fechamento. O total confirmado ficou em zero enquanto a pendência estava aberta. Após confirmação manual, o total passou a R$ 1.490,25 e o indicador passou de 0 de 1 para 1 de 1.
- No Pro, o teste verificou as colunas equivalentes e a mudança dos totais ao filtrar por título. A soma incluiu 26 negociações de orçamento, mesmo com a página limitada a 25 registros. O banco local verificou isolamento entre organizações, leitura por viewer, bloqueio da escrita por viewer, conflitos de revisão e invalidação da confirmação.
- Lint, tipagem, build, 32 testes unitários, 10 verificações de banco e 7 cenários do Playwright passaram. A inspeção em 390, 768 e 1440 px cobriu foco, contraste, toque e rolagem. Foram usados dados fictícios e navegador emulado. A migration foi aplicada no Saints — Homologação, onde conferimos o histórico, a RLS e os privilégios. [Arquitetura e cálculo](BACKEND_ARCHITECTURE.md#totais-no-kanban) · [Registro de homologação](HOMOLOGACAO.md#verificação-com-um-projeto-supabase-de-homologação)

## Respostas rápidas no Atendimento

- O teste de navegador salvou uma chave Pix fictícia, endereço, preço e link de agendamento em Minha Empresa. Uma conversa já aberta consultou os dados novos e inseriu cada atalho no rascunho, preservando o texto anterior. Sem envio confirmado, o banco manteve a mesma contagem de mensagens.
- A validação cobriu um campo vazio, chave Pix inválida com preservação do formulário, limite do rascunho, envio explícito do texto revisado e desaparecimento dos atalhos ao devolver a conversa à IA. O PostgreSQL embarcado verificou permissões, isolamento entre duas organizações e deduplicação do uso.
- Playwright e Axe verificaram teclado, foco, áreas de toque de 44 px, contraste e ausência de rolagem horizontal em 390, 768 e 1440 px. Passaram lint, tipagem, build, 30 testes unitários, 9 de banco, 28 de Python e 13 cenários de navegador, incluindo Atendimento, chat geral, simulador e navegação por plano. Foram usados navegador emulado, modelo e transporte de teste. [Arquitetura e medição](BACKEND_ARCHITECTURE.md#respostas-rápidas)

## Lead quente e transbordo humano

- O Atendimento persistiu pedidos de Pix e confirmações de agendamento como intenção de compra. O teste no navegador encaminhou pedidos de ajuda humana com motivo próprio, inclusive após uma frase negativa sobre pagamento. Em todos esses casos, a fila registrou a mensagem do cliente e manteve a IA pausada.
- O PostgreSQL embarcado aplicou a migration da fila e verificou isolamento entre duas organizações, permissões por papel, atribuição concorrente, alertas deduplicados e descarte de respostas atrasadas. O teste de navegador observou o aviso em **Hoje** e confirmou que a falha de aviso manteve a pendência disponível.
- O teste assumiu uma conversa, exibiu o responsável e o tempo até a atribuição, reteve novas mensagens durante a pausa e confirmou que a IA respondeu a uma nova mensagem depois da devolução de controle.
- Passaram lint, tipagem, build, 27 testes unitários, 8 de banco, 28 de Python e 12 cenários de navegador. Playwright verificou teclado, foco, contraste com Axe e rolagem em 390, 768 e 1440 px. A validação usou transporte local e dados fictícios. [Arquitetura do transbordo](BACKEND_ARCHITECTURE.md#atendimento-e-transbordo-humano)

## Testar minha IA

- Em Minha Empresa, o teste salvou revisão por R$ 150 e atendimento até 11h, alterou os dados para R$ 290 e atendimento até 19h e confirmou que a resposta usou os dois valores novos. A conversa foi limpa na interface.
- A integração local recusou o pedido para criar card, enviar mensagem, disparar alerta e registrar venda. A auditoria observou apenas a RPC de adoção. O histórico e as cotas do chat real continuaram iguais. A API recusou requisições sem sessão, de origem externa e para outra organização.
- Playwright verificou teclado, foco, contraste com Axe e ausência de rolagem horizontal em 390, 768 e 1440 px. Passaram lint, tipagem, build, 24 testes unitários, 6 de banco, 25 testes Python e 13 cenários de navegador da Saints IA, dos planos e do monitor.
- A resposta usou um modelo de teste. O transporte pelo SDK oficial também foi testado com HTTP simulado para conferir o esquema de saída e a ausência de ferramentas. A migration de adoção foi validada no PostgreSQL embarcado. [Arquitetura do simulador](BACKEND_ARCHITECTURE.md#testar-minha-ia)

## Monitor de conexão do WhatsApp

- O PostgreSQL embarcado aplicou as 17 migrations. Os testes verificaram o isolamento entre duas organizações, a reserva de um alerta por incidente e o bloqueio de gravações pelo usuário.
- A integração de teste aplicou a migration, simulou dez minutos de queda e registrou um único alerta. Uma resposta sem o identificador deixou o incidente aberto. A mensagem sintética autorizada passou pelo Next.js e pelo FastAPI com modelo simulado, encerrou o incidente e gravou o tempo de retomada.
- Lint, tipagem, build, 24 testes unitários e 5 testes de banco passaram. A versão compilada passou os 8 cenários privados do monitor e dos planos, com teclado, foco, contraste pelo Axe e layout em 390, 768 e 1440 px no Chromium. O workspace público passou 18 cenários em Chrome, Firefox e WebKit.
- A simulação usou dados fictícios e execução local. A validação por um número real de WhatsApp e a entrega de e-mail dependem dos respectivos provedores. [Operação do monitor](BACKEND_ARCHITECTURE.md#monitor-de-conexão-do-whatsapp)

## Sincronização entre aparelhos

- No checkout isolado desta entrega, passaram lint, tipagem, build, 11 testes unitários, duas suítes PostgreSQL, 52 testes de navegador, 11 testes de autenticação e dois testes com Gemini simulado. O backend passou sete testes no Python 3.12. Os testes de importação cobriram prévia sem gravação, repetição, conflitos e isolamento. O endpoint de projetos retornou `401` sem sessão e usou `private, no-store`.
- As auditorias de dependências de produção de JavaScript e do ambiente Python não apontaram vulnerabilidades conhecidas. Bandit e a varredura de segredos passaram.
- No PC, o site e o backend responderam nas portas locais e usam o projeto Supabase Saints. A persistência da IA está desligada no serviço instalado. Publicação, migrations e importação real aguardam autorização. O notebook e o teste bidirecional entre aparelhos estão pendentes.

## Proteção contra senhas expostas

- Os 11 testes de autenticação passaram com serviços simulados. O cadastro recusou a senha de teste exposta e uma consulta indisponível. A recuperação recusou a senha exposta e aceitou uma senha válida no mesmo fluxo. A consulta real por prefixo reconheceu um exemplo público de senha exposta.
- A prévia HTTPS publicou o aviso sobre senhas expostas no cadastro e exigiu login para abrir o workspace. A organização do Supabase está no plano gratuito. A política nativa de detecção de senhas vazadas permanece fora do plano. [Documentação do Supabase](https://supabase.com/docs/guides/auth/password-security)

## Projetos e respostas progressivas da Saints IA

- No endereço público publicado, a interface mostrou um trecho antes da conclusão da resposta. **Novo chat** preservou o conteúdo e permitiu reabrir a conversa. Projetos, limpeza confirmada e reagendamento por **Ações da Saints** foram verificados com provedor e dados fictícios nos testes de navegador.
- O backend rejeitou consulta sem sessão e isolou o progresso entre duas contas. Os testes em PGlite confirmaram RLS para o CRM e histórico. As auditorias das dependências JavaScript e Python não apontaram vulnerabilidades conhecidas. O Supabase hospedado informa que a verificação de senhas vazadas está desativada. [Proteção de senhas no Supabase](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)
- A prévia preserva o endereço durante esta atualização e depende do túnel temporário. A migration do histórico de IA ainda não consta no Supabase hospedado. Nesta prévia, projetos e histórico ficam na aba.

## Saints IA na prévia HTTPS · 30/11/2026

- Lint, tipagem no build de prévia, 11 testes unitários, 6 do backend, 44 de navegador e 10 de autenticação passaram. A suíte autenticada do chat passou em streaming e JSON com provedor simulado. Cobriu pergunta digitada, cancelamento, busca, exclusão do histórico, rejeição de outra origem, axe e layout em 390, 768 e 1440 px.
- No link público, o provedor real respondeu corretamente à multiplicação de 17 por 24 e explicou as fases da Lua. Na pergunta sobre reagendar, citou **Reagendar** e **Confirmar nova data**, como na interface do CRM. A API recusou o acesso sem sessão. A prévia mantém conversas temporárias e entrega respostas completas em JSON devido ao limite de transporte do túnel.
- Em navegador com provedor simulado, **Mostrar** e **Ocultar** preservaram o valor e o foco com teclado no login. A confirmação de senha do cadastro alternou de forma independente, sem envio do formulário e sem overflow em 320 px. Os dois formulários da prévia HTTPS exibiram os controles e iniciaram com os campos ocultos.

## Do cadastro ao primeiro orçamento · 30/11/2026

- `pnpm lint`, `pnpm typecheck` e `pnpm build` concluíram com sucesso. `pnpm test:unit` passou em 10 testes. `pnpm test:db` passou no cenário de RLS com duas contas e acesso anônimo em PostgreSQL embarcado.
- `pnpm test --reporter=line` passou em 44 testes de Chrome, Edge, Firefox e WebKit no Windows. A suíte verificou a proposta da landing, a navegação pública, a proteção de rotas, a demonstração local, o foco e os layouts.
- `pnpm test:auth --reporter=line` passou em nove testes com provedor simulado. O percurso inclui confirmação de cadastro, abertura do formulário por dois pedidos concorrentes com um único modelo inicial, preservação dos campos em erro recuperável, confirmação de gravação, retomada após login, reagendamento para amanhã, edição sem perder a nova data, histórico, consulta por Orçamentos, resposta contextual da Saints IA e reabertura da proposta salva. Uma segunda organização não encontrou nem abriu o orçamento por URL direta.
- O painel autenticado foi verificado em 390, 768 e 1440 px, com emulação de celular com toque, teclado e teste de reflow. O axe não encontrou violações nos cenários analisados. A revisão visual incluiu a landing e o painel. Sessões com participantes, envio de e-mails reais e comportamento de teclado virtual em aparelhos físicos aguardam homologação.

No teste de autenticação com provedor simulado, **Sair da conta** foi acionado pelo teclado no cabeçalho a 390 px. O fluxo removeu o cookie persistente, voltou ao login e redirecionou a tentativa de reabrir o workspace.

A suíte de autenticação exercitou o cadastro imediato com provedor simulado, a sessão que termina com o navegador e a sessão persistente, incluindo o retorno ao workspace e OAuth. Os atalhos da agenda e de Primeiros passos preservam navegação por teclado e áreas de toque. Cadastro sem confirmação e Google em ambiente real dependem das configurações do projeto Supabase.

A demonstração pública foi encerrada. Landing, cadastro e login oferecem o acesso ao workspace privado. A suíte interna conserva os percursos anteriores por meio da configuração local de testes. A validação com parceiros exige uma conta real num Supabase Saints configurado.

Na revisão de acesso privado, passaram lint, tipagem, build, 44 testes de navegador, 7 de autenticação com provedor simulado e 10 unitários. O PostgreSQL embarcado verificou os papéis e o acesso entre organizações. A verificação da versão compilada confirmou que `/demo` e `/app` redirecionam visitantes para login e que essas respostas dispensam cache. O OAuth recusou a inicialização por GET e por POST de outra origem.

## Validação do CRM piloto

- Build, tipagem e lint passaram. O Playwright executou 44 testes em Chrome, Edge, Firefox e WebKit no Windows, incluindo o percurso demonstrativo em 390, 768 e 1440 px. A revisão visual em 390 px também usou toque simulado.
- A suíte autenticada passou em seis cenários com provedor simulado. Incluiu os redirecionamentos de Google e GitHub, a retomada de um orçamento em uma nova sessão, o reagendamento e a gravação de uma oferta revisada. O PostgreSQL embarcado verificou isolamento entre organizações, papel viewer, rejeição de revisões desatualizadas e reenvio de ações sem duplicar o histórico.
- Na medição anterior de laboratório com Lighthouse 13.6.0 em modo móvel, Chromium e build local, a landing obteve 96 em desempenho e 100 em acessibilidade, com LCP de 2,57 s. A criação de CRM da demonstração obteve 99 e 100, com LCP de 0,91 s. CLS foi zero nas duas páginas.
- A homologação com Supabase hospedado, OAuth, e-mail e restauração, a avaliação em aparelhos físicos e as sessões com participantes aguardam execução. A composição de ofertas usa as regras da Saints e os dados da oportunidade. A ativação de um modelo externo, pagamentos e envios operacionais permanecem pendentes. [Roteiro do piloto](HOMOLOGACAO.md)

| Entrega | Implementação local |
| --- | --- |
| 3 | Cadastro PF/PJ, login, confirmação de e-mail, recuperação, logout, onboarding e proteção de rotas no servidor. |
| 4 | Workspace com menu recolhível, indicadores de exemplo, atalhos e configurações. |
| 5 | Criador de CRM por template ou linguagem natural, schema Zod, prévia, funil, edição, busca, histórico e reinicialização. |
| 6 | Saints AI com base de conhecimento, sugestões, histórico em memória e limite por sessão. |
| 7 | Configuração e histórico de simulações, atendimento com transferência simulada, funil de vendas e checklist administrativo. |
| 8 | Preços ilustrativos, área de planos, minutas de políticas, consentimento, feedback no workspace autenticado e prévia local na demonstração. |
| 9 | Lint, tipagem, build, suíte de navegador e teste de isolamento no PostgreSQL local. |

## Executar

Use `pnpm install --frozen-lockfile` e `pnpm dev`. Acesse `/login` com o Supabase configurado. Os testes internos de `/demo` usam exemplos fictícios no navegador. Em um workspace autenticado, a confirmação de feedback exige a gravação no banco.

Para validar a integração real, use o perfil `staging` e siga o roteiro de configuração do ambiente, dos redirecionamentos de conta e das migrations. [Homologação da Saints](HOMOLOGACAO.md)

## Limites do MVP

O onboarding provisiona uma organização com proprietário autenticado. A API e o PostgreSQL aplicam acesso por organização e papel aos modelos de CRM. O feedback do proprietário usa tabela própria com leitura reservada à administração do banco. Contatos, oportunidades e simulações usam dados fictícios. Convites e gestão de papéis pela interface ficam para uma evolução do produto. [Arquitetura do backend](BACKEND_ARCHITECTURE.md)

A configuração de contas e e-mails exige um projeto Saints. As políticas são minutas e dependem da revisão jurídica e dos dados oficiais do controlador. A indexação das páginas públicas exige perfil de produção, origem HTTPS e autorização explícita na configuração. A demonstração e as rotas privadas usam metadados de exclusão da indexação.

## Verificação local

- O cabeçalho da página inicial passou nos 12 testes da landing após a troca para o símbolo cromado sem texto. [Validação da página inicial](LANDING_PAGE.md)
- Em 1º de dezembro de 2026, a revisão da página inicial com o S cromado passou em lint, tipagem, build e 12 testes de navegador no Windows. O cenário visual foi inspecionado no Chromium em 390 e 1440 px. [Verificação da landing](LANDING_PAGE.md)
- `pnpm lint`, `pnpm typecheck` e `pnpm build` passaram.
- `pnpm test --reporter=line` passou com 44 testes em Chrome, Edge, Firefox e WebKit no Windows. A suíte cobre proteção de rotas sem sessão, PF/PJ, CRM, assistente, operações, políticas, consentimento e navegação pelo teclado na prévia da landing com JavaScript desativado. O axe retornou zero violações nos cenários automatizados cobertos.
- A revisão visual pelo Chromium verificou a landing e o workspace nas larguras de 390 e 1440 px, sem overflow horizontal.
- A landing foi verificada entre 320 e 2560 px. CRM, configurações e planos passaram em 320, 768, 1440 e 2560 px. A emulação de Pixel 7, iPhone 13 e iPad de 7ª geração verificou a landing, o foco por toque e o formulário de prévia do CRM. A verificação em aparelhos físicos permanece pendente.
- `pnpm test:db` aplica as seis migrations em PostgreSQL embarcado. Verifica provisionamento de organizações existentes, leitura e escrita isoladas, papel `viewer`, acesso anônimo, limites de configuração, revisões concorrentes, histórico sem duplicação e isolamento de ofertas.
- `pnpm test:auth` inicia um provedor simulado em loopback. A suíte cobre cadastro PF/PJ, confirmação por token e por código PKCE, renovação e revogação da sessão, onboarding, recuperação, logout, feedback, CRM persistido e assistente privada. As verificações incluem origem inválida, payload excessivo e revisão desatualizada.
- Em 3 de dezembro de 2026, `pnpm test:gemini` com a versão compilada, autenticação simulada e transporte progressivo verificou o envio por Enter, a quebra de linha por Shift+Enter, a composição de caracteres e a seleção de Assistência. A tela foi conferida no Chromium entre 320 e 1440 px.
- `pnpm test:unit` passou com nove testes de templates de CRM, ambiente, simulações e classificação dos retornos.
- `pnpm smoke:preview` passou nas seis verificações HTTP da prévia de produção local, incluindo `/healthz`, rastreamento desativado e redirecionamento anônimo de `/app`.
- `pnpm audit --prod` retornou zero vulnerabilidades conhecidas no catálogo consultado.

Em uma navegação local por página no Chromium, com viewport de 390 × 844 e sem limitação de rede, o LCP ficou em 1.312 ms na landing, 216 ms no workspace e 1.608 ms no CRM. As três páginas renderizaram sem overflow horizontal nessa medição. [Workspace desktop](design/workspace-1440.png) · [Workspace mobile](design/workspace-390.png)

O WebP de 9.198 bytes atende às telas de até 560 px e até 820 px com densidade de até 1,5 dppx. A imagem principal tem 27.626 bytes. Os dois arquivos de fonte passaram de 140.700 para 52.528 bytes. Na revisão responsiva de 28 de novembro, o Lighthouse 13.6.0 em modo móvel na prévia de produção local registrou 96 em performance e 100 em acessibilidade, LCP de 2,57 s, TBT de 109 ms e CLS de 0. A meta de 90 em performance foi atendida nessa medição de laboratório. Na aferição anterior, boas práticas marcou 100 e SEO marcou 66 com indexação desabilitada.

O pipeline de qualidade também passou no GitHub Actions para o commit inicial da V2.1. [Execução da V2.1](https://github.com/Saints777675/Saints/actions/runs/46158760370)

Em 3 de dezembro, o projeto Saints no Supabase estava ativo e as oito tabelas existentes no esquema público tinham RLS habilitada. O acesso por e-mail exigia confirmação. Google e GitHub estavam desativados. As tabelas do histórico persistente da IA e os novos índices do histórico de retornos aguardam migrations remotas. A entrega de e-mail e as métricas de campo dependem de homologação com usuários.

## Verificação local de carregamento e navegação

Na build de produção local, `/` e `/estetica-automotiva` passaram a aparecer como rotas estáticas (`○`) no relatório do Next.js; `/app` permaneceu dinâmica (`ƒ`). `pnpm.cmd lint`, `pnpm.cmd typecheck`, `pnpm.cmd test:unit` (89/89) e `pnpm.cmd build` passaram. A prévia local compilada em modo demonstração foi inspecionada no Chromium em 390 e 1440 px: home, segmento e navegação Hoje → Agenda sem overflow horizontal e sem exceções no navegador. A primeira resposta de navegação da home foi 139 ms em 390 px e 11 ms em 1440 px, sem limitação de rede ou CPU; são amostras de laboratório, não valores de campo nem comparação controlada com a versão anterior. O teste legado `automotive-only.spec.ts` falhou em expectativas de conteúdo da home que não existe mais (selo de dados fictícios e outros textos antigos); precisa ser atualizado ao conteúdo aprovado.
