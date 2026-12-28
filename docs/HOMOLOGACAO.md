# Homologação da Saints

## Roteiro do piloto de CRM

1. Sem entrar, leia a página inicial e explique com suas palavras o que a Saints faz. Em seguida, crie uma conta autorizada, confirme o e-mail se a configuração exigir e dê um nome ao espaço.
2. Escolha **Novo orçamento**. Use um pedido fictício de instalação de ventilador, um contato de exemplo, uma etapa e a data do próximo retorno. Após salvar, abra o pedido pela confirmação. Confira em outro cenário que os exemplos da demonstração não aparecem nos Orçamentos.
3. Saia, entre novamente e encontre o pedido em **Hoje**. Reagende para amanhã diretamente na agenda. Confira a nova data em **Próximos 7 dias**, abra o orçamento e confirme a data no formulário e o registro no histórico. Edite a etapa e verifique que a nova data foi preservada.
4. No pedido, escolha **Preparar proposta com IA**. Revise serviço, itens, valor, validade e condições e confirme a gravação. Reencontre a proposta e o histórico no orçamento. Use uma segunda organização para conferir que o registro não aparece na agenda, não abre pelo link direto e não pode ser editado.

Use o próprio celular do participante e faça a primeira rodada sem orientação. Registre em cada tarefa o ambiente, o aparelho, se foi concluída, se exigiu ajuda, onde a pessoa parou e o que esperava encontrar. Use os bloqueios recorrentes para definir a próxima revisão. Separe registros de emulação e de aparelhos físicos. Na homologação hospedada, inclua a entrega de e-mail real e a restauração em projeto isolado com dados fictícios.

Na revisão da proposta, peça à pessoa que alterne entre dois pedidos fictícios. Observe se identifica qual pedido está editando, se revisa o preço depois de uma alteração e se reencontra a proposta depois de sair e entrar novamente. Registre uma linha por participante e tarefa, sem nomes, e-mails ou dados de clientes.

| Perfil e aparelho | Tarefa | Concluiu sem ajuda? | Onde parou e o que esperava | Ajuste a avaliar |
| --- | --- | --- | --- | --- |
| MEI · a preencher na sessão | | | | |
| Pequena equipe · a preencher na sessão | | | | |

### Ativação do acesso social e e-mail

1. Em um projeto Supabase da Saints, aplique as migrations em ordem. Configure a origem usada para acessar a aplicação em `SITE_URL`, a URL do projeto em `NEXT_PUBLIC_SUPABASE_URL` e sua chave publicável em `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
2. Em cada aplicativo OAuth, registre o callback informado pelo Supabase, no formato `https://<projeto>.supabase.co/auth/v1/callback`. Cadastre os Client IDs e Client Secrets de Google e GitHub em Auth → Providers do Supabase. Na lista de redirecionamentos do Supabase, inclua a origem exata da Saints com `/auth/confirm?flow=oauth`. Exponha os botões dos provedores configurados com `SAINTS_OAUTH_PROVIDERS=google,github`. [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [GitHub](https://supabase.com/docs/guides/auth/social-sign-in/auth-github)
3. Habilite cadastro por e-mail com confirmação, SMTP transacional e remetente verificado. Configure os redirecionamentos de confirmação e recuperação abaixo. O SMTP padrão do Supabase tem restrições de destinatários. [SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
4. Com contas autorizadas, verifique aceite, login, recuperação, logout e tentativa de abrir outra organização. Confira a vinculação de identidades que compartilham um e-mail. Armazene os segredos dos provedores no Supabase e use apenas a chave publicável da aplicação.

Quando o Supabase retorna uma sessão no cadastro por senha, a Saints abre o onboarding imediatamente. Antes de combinar cadastro sem verificação e Google, valide a vinculação de identidades por e-mail. Desligar **Confirm Email** faz o Supabase marcar o endereço como confirmado sem verificar sua posse. [Configuração de autenticação](https://supabase.com/docs/guides/auth/general-configuration) · [Vinculação de identidades](https://supabase.com/docs/guides/auth/auth-identity-linking)

Marque **Manter conectado neste navegador** ao criar a conta ou entrar para conservar o cookie de sessão ao fechar o navegador. Desmarcado, os cookies desse novo acesso duram a sessão do navegador. Teste o retorno pela tela de login e o encerramento explícito com **Sair da conta** no cabeçalho do workspace. Sessões emitidas antes desta atualização preservam a validade original.

No login e no cadastro, digite uma senha fictícia e alterne **Mostrar** e **Ocultar** com toque e teclado. Confira que os campos começam ocultos, que o valor permanece ao alternar e que o botão de confirmação no cadastro afeta somente seu campo. A alternância nunca envia o formulário.

No cadastro e na definição de uma nova senha, a Saints consulta o Pwned Passwords pelo prefixo de cinco caracteres do hash. A correlação do sufixo ocorre no servidor. Senhas expostas são recusadas. A indisponibilidade da consulta adia a criação ou troca de senha. No plano gratuito, a proteção se aplica aos formulários da Saints. A política nativa que também cobre chamadas diretas ao Supabase requer plano Pro ou superior. [Consulta por prefixo](https://haveibeenpwned.com/API/v3#PwnedPasswords) · [Proteção nativa do Supabase](https://supabase.com/docs/guides/auth/password-security)

Use [.env.example](../.env.example) como referência para `.env.local` em desenvolvimento e para as variáveis do ambiente hospedado. Rode a verificação do perfil antes do build. As rotas `robots.txt` e `sitemap.xml` consultam o perfil e a origem do servidor quando recebem uma requisição.

| Perfil | Configuração |
| --- | --- |
| `local` | HTTP em loopback ou HTTPS. A tela de login só aceita contas com o Supabase configurado. `SAINTS_DEMO_MODE=1` libera a demonstração local apenas quando `SITE_ENVIRONMENT=local` (ou indefinido) e `SITE_URL` é de loopback (ou indefinida), sem `SAINTS_AUTH_TEST=1` nem `SAINTS_REQUIRE_AUTH=1`. |
| `preview` | Origem HTTPS e Supabase configurado. Indexação desativada. `SAINTS_DEMO_MODE` deve permanecer desativado (`0`/ausente). |
| `staging` | Origem HTTPS da Saints, endpoint HTTPS do projeto de homologação e chave publicável. Indexação desativada. `SAINTS_DEMO_MODE` deve permanecer desativado (`0`/ausente). |
| `production` | Origem HTTPS e projeto Supabase próprio. A indexação pública requer `SITE_INDEXING_ENABLED=true`. `SAINTS_DEMO_MODE` deve permanecer desativado (`0`/ausente). |

Execute `pnpm env:check local`, `pnpm env:check preview` ou `pnpm env:check staging`, conforme o perfil. A rotina informa apenas os nomes das variáveis e os erros de configuração. A aplicação exige origem válida antes de ativar contas. O cliente do servidor aceita chaves `sb_publishable_…` e chaves `anon` legadas. Os cookies de sessão são `HttpOnly`, `SameSite=Lax` e usam `Secure` nas origens HTTPS. [Tipos de chaves do Supabase](https://supabase.com/docs/guides/getting-started/api-keys) · [Cliente Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client)

### Isolamento do `SAINTS_DEMO_MODE=1`

- `SAINTS_DEMO_MODE=1` é restrito à demonstração local e à prévia pública automatizada (Playwright público e `pnpm smoke:preview`) com `SITE_ENVIRONMENT=local` e `SITE_URL` em loopback (`localhost`, `127.0.0.1`, `[::1]`). Nessas condições, `/app` abre diretamente o estúdio em memória e `/login` e `/register` redirecionam para `/app`.
- Em `preview`, `staging` e `production` (ou sempre que `SAINTS_DEMO_MODE` não for `"1"`, ou com `SAINTS_DEMO_MODE=0`), o modo demonstração é bloqueado (*fail-closed* em `src/config/environment.ts`, `src/config/site.ts`, `src/lib/auth.ts` e `src/proxy.ts`). Nesses ambientes, `/app` exige sessão autenticada no Supabase e validação multi-tenant de organização no servidor, redirecionando acessos não autenticados para `/login`.

## Verificação automatizada da prévia

Para observar a política de scripts, inicie o servidor de homologação com `SAINTS_CSP_REPORT_ONLY=1` e acompanhe as violações no navegador. Retire a variável para impor a política após a validação. A política usa nonce por resposta, o que exige HTML sob demanda. Confira `Strict-Transport-Security` na origem HTTPS e o acesso HTTP ao loopback. O HSTS é aplicado ao próprio host.

Em 3 de dezembro de 2026, o Supabase conectado informou que o cadastro por e-mail requer confirmação e que Google e GitHub estão desativados. A verificação da vinculação com contas reais depende de provedores configurados em homologação. A rotação da chave de IA depende de credencial substituta ou acesso administrativo ao projeto do provedor.

Na mesma data, as oito tabelas do esquema público hospedado tinham RLS habilitada. A proteção nativa contra senhas vazadas estava desligada. O teste dos formulários verificou o bloqueio de senhas expostas e o tratamento da indisponibilidade do serviço. Os testes locais de banco passaram com duas organizações, um visitante anônimo e o histórico privado de IA. A aplicação remota das migrations do histórico da IA e dos índices de retornos segue pendente.

Na compilação local de produção, a landing abriu com 412, 810 e 1440 px sem rolagem horizontal, erros de execução ou violações de CSP. O nonce mudou ao recarregar a página. Em Chromium com cache frio, os recursos além do HTML somaram aproximadamente 226 kB no perfil de celular e 238 kB nos perfis de tablet e desktop. São medidas de laboratório em loopback. O piloto com pessoas em aparelhos físicos continua pendente.

1. Execute `pnpm build` e inicie o servidor em loopback com `SAINTS_DEMO_MODE=1` e `SITE_ENVIRONMENT=local` (`pnpm preview:local` ou `pnpm start --port 3000`).
2. Em outro terminal, execute `pnpm smoke:preview http://127.0.0.1:3000`. Para uma prévia hospedada, forneça sua origem HTTPS (com `SAINTS_DEMO_MODE` ausente/`0` para validar autenticação real).
3. O teste verifica `/healthz`, a página inicial, os redirecionamentos de `/login` (para `/app` em `SAINTS_DEMO_MODE=1`) e `/demo` (para `/`), a resposta de `/app`, o bloqueio de rastreamento e o sitemap sem URLs na prévia. A rota de saúde indica disponibilidade do servidor. A validação do provedor e do banco ocorre nas etapas de conta e dados. A suíte pública de navegador habilita a demonstração apenas em loopback com `SAINTS_DEMO_MODE=1` e `SITE_ENVIRONMENT=local` (mantendo também a checagem de `SAINTS_INTERNAL_DEMO=1` em `env:check local`).

## Verificação com um projeto Supabase de homologação

Em 14 de dezembro de 2026, as migrations `20261214120000_support_handoff.sql`, `20261214180000_support_quick_replies.sql` e `20261214193000_commercial_deal_totals.sql` foram aplicadas, nessa ordem, apenas no **Saints — Homologação**. O histórico ficou com 19 entradas e os três identificadores originais do Git. As migrations de monitor de conexão e adoção do simulador continuam pendentes nesse projeto.

O catálogo confirmou as colunas `pix_key`, `location` e `scheduling`, com valor padrão vazio, e a RLS nas tabelas de Atendimento e no perfil comercial. Membros leem o próprio workspace. Proprietários e administradores editam o perfil. A tabela privada de uso dos atalhos está sem concessões de acesso direto às contas da aplicação. A RPC valida a organização e o responsável pela conversa. A conferência foi feita no banco, sem criar conversas de teste no ambiente hospedado.

No Kanban, o catálogo confirmou `amount_confirmed_cents`, a regra que vincula a confirmação ao valor da negociação e o gatilho de validação. A RLS mantém a leitura por integrantes da organização e a escrita por `owner`, `admin` e `member`. A RPC de totais roda com as permissões da conta autenticada. O acesso anônimo à coluna e à RPC está bloqueado. A consulta da RPC para uma organização fictícia devolveu uma lista vazia. Os dados existentes ficaram sem confirmação automática.

1. Use um projeto da Saints destinado à homologação. Configure sua origem em `SITE_URL` e o par de credenciais publicáveis do projeto.
2. Configure confirmação por e-mail, provedor de envio, `Site URL` e os redirecionamentos exatos para `/auth/confirm` e `/auth/confirm?flow=recovery` na origem de homologação. Use destinatários de teste. O fluxo PKCE troca um código no mesmo navegador em que o pedido começou. Um template personalizado pode encaminhar `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` na confirmação e usar `type=recovery` na recuperação. [Templates de e-mail](https://supabase.com/docs/guides/auth/auth-email-templates) · [Fluxo PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow)
3. Aplique as migrations em ordem cronológica no projeto de homologação. [Migrations](../supabase/migrations/)
4. Use duas contas fictícias para verificar cadastro, entrega dos links, perfil, recuperação, logout e acesso ao próprio workspace. Confirme o registro de feedback, o ciclo de gravação e exclusão de um modelo de CRM e a rejeição de acesso cruzado.
5. Registre o ambiente, o horário, os resultados e as limitações. Revise as minutas jurídicas, o controlador e os canais oficiais antes de publicar.

`pnpm test:auth` inicia um servidor de teste separado em 3183 com `SAINTS_DEMO_MODE=0` e `SAINTS_AUTH_TEST=1`. O provedor simulado usa 3182 e a saída do Next fica em `.next-auth`, o que permite manter `pnpm dev` aberto em 3000. A suíte verifica a troca PKCE, os cabeçalhos do callback, a renovação da sessão, a revogação e o retorno ao formulário quando o link de recuperação expirou. `pnpm test:db` aplica as migrations em PostgreSQL embarcado (`PGlite` com `btree_gist`) e verifica as permissões. O projeto hospedado e a entrega de e-mail aguardam um ambiente Saints acessível.

Para a ativação controlada da Saints IA, cota de mídia (`20` fotos / `5` vídeos), erro limpo `503` e trilha `organization_ai_tool_audits` em homologação, siga o roteiro específico em [Ativação controlada da Saints IA em staging](ai/AI_STAGING_ACTIVATION.md).

### Migrations pendentes para staging e estado da Sprint 2

Na conferência anterior do **Saints — Homologação** (14 de dezembro de 2026, linha de base com 19 entradas até `20261214193000_commercial_deal_totals.sql`), permaneceram pendentes no remoto todas as migrations locais posteriores e as anteriores ainda não aplicadas. Nenhuma migration remota ou deploy foi executado na Sprint 2; a aplicação em staging aguarda autorização explícita do fundador.

#### Pré-requisitos SQL obrigatórios antes das migrations do estúdio

1. Consultar `supabase_migrations.schema_migrations` no projeto remoto de homologação antes de qualquer aplicação para confirmar quais migrations anteriores já constam no histórico:
   - `20261212210000_connection_monitor.sql`
   - `20261213160000_ai_simulator_adoption.sql`
   - `20261216150000_capture_pages.sql` (**pré-requisito SQL obrigatório** antes de `20261218195500_studio_access.sql`, pois `studio_access.sql` cria a política restritiva de RLS `studio_capture_settings` sobre `public.capture_pages`)
   - `20261216160000_google_reviews_engine.sql`
2. Não executar aplicação remota nem deploy sem autorização específica do fundador.

#### Ordem exata das 8 migrations pendentes do estúdio/IA para staging

Após garantir os pré-requisitos acima (em especial `20261216150000_capture_pages.sql`), aplicar exatamente nesta ordem cronológica:

1. `20261218195500_studio_access.sql` (`studio_access`)
2. `20261218201000_customer_assets.sql` (`customer_assets`)
3. `20261218202500_organization_catalog.sql` (`organization_catalog`)
4. `20261218204000_commercial_quote_decisions.sql` (`commercial_quote_decisions`)
5. `20261219130000_resource_reservations.sql` (`resource_reservations`)
6. `20261219163000_studio_operations_returns.sql` (`studio_operations_returns`)
7. `20261219180000_pilot_metrics.sql` (`pilot_metrics`)
8. `20261219193000_saints_ai_operations.sql` (`saints_ai_operations`)

> **Observação sobre migration intermediária de padrão:** `20261219190000_automotive_workspace_default.sql` fica cronologicamente entre `#7` (`20261219180000_pilot_metrics.sql`) e `#8` (`20261219193000_saints_ai_operations.sql`) e define `'estetica_automotiva'` como valor padrão de `organizations.segment` para novas organizações.

#### Verificação pré-aplicação e pós-aplicação

- **Pré-aplicação:** validar localmente todas as migrations com `pnpm test:db` em `PGlite` embarcado, conferir `supabase_migrations.schema_migrations` no projeto remoto e confirmar que `20261216150000_capture_pages.sql` consta antes de aplicar `20261218195500_studio_access.sql`.
- **Pós-aplicação (após autorização):** reconsultar `supabase_migrations.schema_migrations` confirmando a presença ordenada das versões aplicadas, verificar `public.capture_pages`, `organizations.segment`, RLS e RPCs com duas contas fictícias isoladas e confirmar `SAINTS_DEMO_MODE` desativado (`0`/ausente) no ambiente hospedado.

#### Resumo objetivo da Sprint 2

- **Modularização de `src/server/open-studio/`:** o antigo `src/server/open-studio/runtime.ts` (1.786 linhas) foi decomposto em 7 módulos de domínio + fachada, todos estritamente abaixo de 350 linhas e sem importações circulares (`store.ts` 269, `catalog.ts` 236, `contacts.ts` 189, `quotes.ts` 260, `agenda.ts` 268, `today.ts` 317, `assistant.ts` 151 e `runtime.ts` 151 linhas), preservando integralmente os 6 exports públicos (`OPEN_STUDIO_USER_ID`, `OPEN_STUDIO_ORG_ID`, `resetOpenStudioStore`, `openStudioFetch`, `openStudioIdentity`, `openStudioPublicClient`).
- **Isolamento de `SAINTS_DEMO_MODE=1` e autenticação real:** o acesso livre em memória foi isolado por checagens *fail-closed* restritas a ambiente local/loopback (`src/config/environment.ts`, `src/config/site.ts`, `src/lib/auth.ts`, `src/proxy.ts`), restaurando sessão Supabase, isolamento multi-tenant e fluxos de conta quando `SAINTS_DEMO_MODE` está ausente ou igual a `"0"`.
- **Estado das migrations:** todas as migrations locais foram validadas em `PGlite` embarcado (`pnpm test:db`); o projeto remoto de staging permanece pendente aguardando autorização explícita do fundador para aplicação.

## Catálogo de assinaturas Stripe

O sandbox Saints (`acct_1UiHBpPMLjHYSXTd`) tem três produtos de teste com preços mensais em BRL. Os valores são ilustrativos e foram cadastrados sem configuração de Stripe Tax. O Free é oferecido no app e o Enterprise permanece sob consulta.

| Plano no app | Produto na Stripe | Mensalidade de teste | ID do preço |
| --- | --- | --- | --- |
| `plus` | `saints_plus` | R$ 49,00 | `price_1UiHDDPMLjHYSXTdeshHYVpT` |
| `pro` | `saints_pro` | R$ 149,00 | `price_1UiHDFPMLjHYSXTdDm2jIYfN` |
| `ultra` | `saints_ultra` | R$ 399,00 | `price_1UiHDEPMLjHYSXTdQmFh4muV` |

Para reconciliar o catálogo, localize cada produto pelo ID e confira o preço padrão, a moeda, a periodicidade e o modo de teste antes de criar qualquer recurso. A consulta após a configuração retornou três produtos ativos, três preços ativos e nenhum preço inativo.

A integração com o app depende de Checkout para assinaturas, webhook com verificação de assinatura e tratamento de reenvios, e Portal do Cliente. A etapa seguinte deve vincular a assinatura à organização no servidor e testar os fluxos no sandbox. Armazene a chave da API e o segredo de assinatura do webhook no cofre do servidor. [Stripe Checkout](https://docs.stripe.com/billing/quickstart) · [Webhooks](https://docs.stripe.com/billing/subscriptions/webhooks) · [Portal do Cliente](https://docs.stripe.com/customer-management)

## Dados para a revisão jurídica

As minutas em `/terms`, `/privacy`, `/cookies`, `/refund-policy`, `/acceptable-use` e `/security` descrevem o MVP. Para fechar a revisão, reúna a identificação e o canal oficial do controlador, os operadores efetivos, finalidades e bases de tratamento, retenção, exclusão, transferência internacional e o fluxo de atendimento aos titulares. Confirme quem responde por incidentes e solicitações. As condições comerciais devem ser aprovadas quando houver contratação.
