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
| `local` | HTTP em loopback ou HTTPS. A tela de login só aceita contas com o Supabase configurado. |
| `preview` | Origem HTTPS e Supabase configurado. Indexação desativada. |
| `staging` | Origem HTTPS da Saints, endpoint HTTPS do projeto de homologação e chave publicável. Indexação desativada. |
| `production` | Origem HTTPS e projeto Supabase próprio. A indexação pública requer `SITE_INDEXING_ENABLED=true`. |

Execute `pnpm env:check local`, `pnpm env:check preview` ou `pnpm env:check staging`, conforme o perfil. A rotina informa apenas os nomes das variáveis e os erros de configuração. A aplicação exige origem válida antes de ativar contas. O cliente do servidor aceita chaves `sb_publishable_…` e chaves `anon` legadas. Os cookies de sessão são `HttpOnly`, `SameSite=Lax` e usam `Secure` nas origens HTTPS. [Tipos de chaves do Supabase](https://supabase.com/docs/guides/getting-started/api-keys) · [Cliente Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client)

## Verificação automatizada da prévia

Para observar a política de scripts, inicie o servidor de homologação com `SAINTS_CSP_REPORT_ONLY=1` e acompanhe as violações no navegador. Retire a variável para impor a política após a validação. A política usa nonce por resposta, o que exige HTML sob demanda. Confira `Strict-Transport-Security` na origem HTTPS e o acesso HTTP ao loopback. O HSTS é aplicado ao próprio host.

Em 3 de dezembro de 2026, o Supabase conectado informou que o cadastro por e-mail requer confirmação e que Google e GitHub estão desativados. A verificação da vinculação com contas reais depende de provedores configurados em homologação. A rotação da chave de IA depende de credencial substituta ou acesso administrativo ao projeto do provedor.

Na mesma data, as oito tabelas do esquema público hospedado tinham RLS habilitada. A proteção nativa contra senhas vazadas estava desligada. O teste dos formulários verificou o bloqueio de senhas expostas e o tratamento da indisponibilidade do serviço. Os testes locais de banco passaram com duas organizações, um visitante anônimo e o histórico privado de IA. A aplicação remota das migrations do histórico da IA e dos índices de retornos segue pendente.

Na compilação local de produção, a landing abriu com 412, 810 e 1440 px sem rolagem horizontal, erros de execução ou violações de CSP. O nonce mudou ao recarregar a página. Em Chromium com cache frio, os recursos além do HTML somaram aproximadamente 226 kB no perfil de celular e 238 kB nos perfis de tablet e desktop. São medidas de laboratório em loopback. O piloto com pessoas em aparelhos físicos continua pendente.

1. Execute `pnpm build` e `pnpm start --port 3000`.
2. Em outro terminal, execute `pnpm smoke:preview http://127.0.0.1:3000`. Para uma prévia hospedada, forneça sua origem HTTPS.
3. O teste verifica `/healthz`, a página inicial, os redirecionamentos de `/login` e `/demo`, a resposta de `/app`, o bloqueio de rastreamento e o sitemap sem URLs na prévia. A rota de saúde indica disponibilidade do servidor. A validação do provedor e do banco ocorre nas etapas de conta e dados. A suíte de navegador habilita a demonstração apenas em loopback com `SAINTS_INTERNAL_DEMO=1` e `SITE_ENVIRONMENT=local`.

## Fase 1 · Saints — Homologação

O projeto Supabase **Saints — Homologação** fica em São Paulo e é separado do projeto Saints original. Ele recebe os dados fictícios dos testes da Fase 1. A aplicação roda localmente. [Dashboard de homologação](https://supabase.com/dashboard/project/xxoiyeigbfedbqzavdat)

Em 10 de dezembro de 2026, Lucas aplicou pelo Supabase CLI as 15 migrations do commit `cd2f322` a partir dos arquivos oficiais. Antes da aplicação, a simulação mostrou o destino esperado e a lista completa. Após a aplicação, uma consulta independente confirmou que nomes, versões e ordem coincidem com o Git, de `20261128015738` até `20261205165000`.

| Verificação de leitura no Supabase | Resultado |
| --- | --- |
| Histórico | 15 migrations registradas, sem divergências com o Git. |
| Tabelas e políticas | 26 tabelas públicas com RLS e políticas por linha. A tabela interna `saints_private.ai_rate_limits` também tem RLS e bloqueia acesso direto de usuários anônimos e autenticados. |
| Papel anônimo | Nenhuma das 27 tabelas concede acesso direto a `anon`. Nenhuma política dessas tabelas concede acesso a `anon` ou `PUBLIC`. |
| Funções comerciais | Sete funções públicas com `SECURITY DEFINER` podem ser chamadas por `authenticated` e recusam execução anônima. O teste com duas organizações deve verificar que cada ação respeita o papel e o espaço ativo, inclusive ao aprovar propostas. |

O Supabase sinaliza a tabela interna sem política como informativa e destaca as sete funções comerciais executáveis por contas autenticadas. A revisão do catálogo confirma permissões declaradas. A validação do comportamento entre organizações e do percurso de cadastro, CRM, lead, proposta, PDF, aprovação e cliente está prevista no item 2. [Regras do verificador do Supabase](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)

### Apontar a Saints local para homologação

1. No Dashboard do projeto de homologação, abra **Connect** e localize a URL do projeto e a chave **Publishable**.
2. Na raiz da Saints, configure localmente `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` no `.env.local`. Use as duas configurações do mesmo projeto. Mantenha `SITE_ENVIRONMENT=local` e `SITE_URL` com o endereço local usado no navegador.
3. Reinicie a Saints para ler a nova configuração. Com o Supabase CLI 3.6.0 autenticado, execute na raiz da Saints (a pasta que contém `supabase/migrations`) `supabase migration list --remote=xxoiyeigbfedbqzavdat`. Cada versão em `Local` deve aparecer na mesma linha em `Remote`, pois uma célula vazia indica que aquela versão falta no lado correspondente.

## Roteiro de validação funcional em homologação

Em 14 de dezembro de 2026, as migrations `20261214120000_support_handoff.sql`, `20261214180000_support_quick_replies.sql` e `20261214193000_commercial_deal_totals.sql` foram aplicadas, nessa ordem, apenas no **Saints — Homologação**. O histórico ficou com 19 entradas e os três identificadores originais do Git. As migrations de monitor de conexão e adoção do simulador continuam pendentes nesse projeto.

O catálogo confirmou as colunas `pix_key`, `location` e `scheduling`, com valor padrão vazio, e a RLS nas tabelas de Atendimento e no perfil comercial. Membros leem o próprio workspace. Proprietários e administradores editam o perfil. A tabela privada de uso dos atalhos está sem concessões de acesso direto às contas da aplicação. A RPC valida a organização e o responsável pela conversa. A conferência foi feita no banco, sem criar conversas de teste no ambiente hospedado.

No Kanban, o catálogo confirmou `amount_confirmed_cents`, a regra que vincula a confirmação ao valor da negociação e o gatilho de validação. A RLS mantém a leitura por integrantes da organização e a escrita por `owner`, `admin` e `member`. A RPC de totais roda com as permissões da conta autenticada. O acesso anônimo à coluna e à RPC está bloqueado. A consulta da RPC para uma organização fictícia devolveu uma lista vazia. Os dados existentes ficaram sem confirmação automática.

1. Use um projeto da Saints destinado à homologação. Configure sua origem em `SITE_URL` e o par de credenciais publicáveis do projeto.
2. Configure confirmação por e-mail, provedor de envio, `Site URL` e os redirecionamentos exatos para `/auth/confirm` e `/auth/confirm?flow=recovery` na origem de homologação. Use destinatários de teste. O fluxo PKCE troca um código no mesmo navegador em que o pedido começou. Um template personalizado pode encaminhar `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` na confirmação e usar `type=recovery` na recuperação. [Templates de e-mail](https://supabase.com/docs/guides/auth/auth-email-templates) · [Fluxo PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow)
3. Aplique as migrations em ordem cronológica no projeto de homologação. [Migrations](../supabase/migrations/)
4. Use duas contas fictícias para verificar cadastro, entrega dos links, perfil, recuperação, logout e acesso ao próprio workspace. Confirme o registro de feedback, o ciclo de gravação e exclusão de um modelo de CRM e a rejeição de acesso cruzado.
5. Registre o ambiente, o horário, os resultados e as limitações. Revise as minutas jurídicas, o controlador e os canais oficiais antes de publicar.

`pnpm test:auth` inicia um servidor de teste separado em 3183. O provedor simulado usa 3182 e a saída do Next fica em `.next-auth`, o que permite manter `pnpm dev` aberto em 3000. A suíte verifica a troca PKCE, os cabeçalhos do callback, a renovação da sessão, a revogação e o retorno ao formulário quando o link de recuperação expirou. `pnpm test:db` aplica as migrations em PostgreSQL embarcado e verifica as permissões. A entrega de e-mail real e o fluxo com contas de homologação ainda precisam de validação.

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
