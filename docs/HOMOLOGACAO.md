# Homologação da Saints

## Roteiro do piloto de CRM

1. Com uma conta de teste, entre na Saints, crie um modelo e cadastre um pedido de orçamento com contato, etapa e data de retorno.
2. Encerre a sessão, entre novamente e encontre a oportunidade na agenda. Conclua ou reagende o retorno e confirme a atualização no painel.
3. Abra a oportunidade na Saints IA, monte uma oferta, revise os campos e confirme a gravação.
4. Reencontre oportunidade, histórico e oferta no CRM. Use uma segunda organização para conferir que o registro não aparece na agenda nem abre pelo link direto.

Para cada tarefa, registre se a pessoa concluiu sem ajuda, onde parou e o que esperava encontrar. Use um aparelho físico quando disponível. Na homologação hospedada, inclua a entrega de e-mail real e a restauração em projeto isolado com dados fictícios.

### Ativação do acesso social e e-mail

Em um projeto Supabase autorizado, habilite os provedores Google e GitHub e configure neles o callback do Supabase. Permita a origem HTTPS da Saints com caminho `/auth/confirm?flow=oauth`. Defina `SAINTS_OAUTH_PROVIDERS=google,github` apenas para os provedores habilitados. Teste login, conta existente com o mesmo e-mail, callback inválido, logout e revogação. Configure o SMTP transacional e o remetente verificado no Supabase para confirmação e recuperação. As chaves e credenciais ficam no provedor e no ambiente. [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [GitHub](https://supabase.com/docs/guides/auth/social-sign-in/auth-github) · [SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

Use [.env.example](../.env.example) como referência para `.env.local` em desenvolvimento e para as variáveis do ambiente hospedado. Rode a verificação do perfil antes do build. Gere um novo build ao mudar de perfil, pois metadados, sitemap e robots são pré-renderizados.

| Perfil | Configuração |
| --- | --- |
| `local` | HTTP em loopback ou HTTPS. A demonstração funciona sem o Supabase. |
| `preview` | Origem HTTPS. O Supabase é opcional. Indexação desativada. |
| `staging` | Origem HTTPS da Saints, endpoint HTTPS do projeto de homologação e chave publicável. Indexação desativada. |
| `production` | Origem HTTPS e projeto Supabase próprio. A indexação pública requer `SITE_INDEXING_ENABLED=true`. |

Execute `pnpm env:check local`, `pnpm env:check preview` ou `pnpm env:check staging`, conforme o perfil. A rotina informa apenas os nomes das variáveis e os erros de configuração. A aplicação exige origem válida antes de ativar contas. O cliente do servidor aceita chaves `sb_publishable_…` e chaves `anon` legadas. Os cookies de sessão são `HttpOnly`, `SameSite=Lax` e usam `Secure` nas origens HTTPS. [Tipos de chaves do Supabase](https://supabase.com/docs/guides/getting-started/api-keys) · [Cliente Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client)

## Verificação automatizada da prévia

1. Execute `pnpm build` e `pnpm start --port 3000`.
2. Em outro terminal, execute `pnpm smoke:preview http://127.0.0.1:3000`. Para uma prévia hospedada, forneça sua origem HTTPS.
3. O teste verifica `/healthz`, landing, demonstração, login, bloqueio de rastreamento e redirecionamento anônimo de `/app`. A rota de saúde indica disponibilidade do servidor. A validação do provedor e do banco ocorre nas etapas de conta e dados.

## Verificação com um projeto Supabase de homologação

1. Use um projeto da Saints destinado à homologação. Configure sua origem em `SITE_URL` e o par de credenciais publicáveis do projeto.
2. Configure confirmação por e-mail, provedor de envio, `Site URL` e os redirecionamentos exatos para `/auth/confirm` e `/auth/confirm?flow=recovery` na origem de homologação. Use destinatários de teste. O fluxo PKCE troca um código no mesmo navegador em que o pedido começou. Um template personalizado pode encaminhar `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` na confirmação e usar `type=recovery` na recuperação. [Templates de e-mail](https://supabase.com/docs/guides/auth/auth-email-templates) · [Fluxo PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow)
3. Aplique as migrations em ordem cronológica no projeto de homologação. [Migrations](../supabase/migrations/)
4. Use duas contas fictícias para verificar cadastro, entrega dos links, perfil, recuperação, logout e acesso ao próprio workspace. Confirme o registro de feedback, o ciclo de gravação e exclusão de um modelo de CRM e a rejeição de acesso cruzado.
5. Registre o ambiente, o horário, os resultados e as limitações. Revise as minutas jurídicas, o controlador e os canais oficiais antes de publicar.

`pnpm test:auth` inicia um servidor de teste separado em 3183. O provedor simulado usa 3182 e a saída do Next fica em `.next-auth`, o que permite manter `pnpm dev` aberto em 3000. A suíte verifica a troca PKCE, os cabeçalhos do callback, a renovação da sessão, a revogação e o retorno ao formulário quando o link de recuperação expirou. `pnpm test:db` aplica as migrations em PostgreSQL embarcado e verifica as permissões. O projeto hospedado e a entrega de e-mail aguardam um ambiente Saints acessível.

## Dados para a revisão jurídica

As minutas em `/terms`, `/privacy`, `/cookies`, `/refund-policy`, `/acceptable-use` e `/security` descrevem o MVP. Para fechar a revisão, reúna a identificação e o canal oficial do controlador, os operadores efetivos, finalidades e bases de tratamento, retenção, exclusão, transferência internacional e o fluxo de atendimento aos titulares. Confirme quem responde por incidentes e solicitações. As condições comerciais devem ser aprovadas quando houver contratação.
