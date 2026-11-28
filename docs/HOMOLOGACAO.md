# Homologação da Saints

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
2. Configure confirmação por e-mail, provedor de envio e redirecionamentos para `/auth/confirm` e `/auth/confirm?flow=recovery` na origem de homologação. Templates personalizados podem usar `token_hash` com `type=signup`, `type=email` ou `type=recovery`.
3. Aplique as migrations em ordem cronológica no projeto de homologação. [Migrations](../supabase/migrations/)
4. Use duas contas fictícias para verificar cadastro, entrega dos links, perfil, recuperação, logout e acesso ao próprio workspace. Confirme o registro de feedback, o ciclo de gravação e exclusão de um modelo de CRM e a rejeição de acesso cruzado.
5. Registre o ambiente, o horário, os resultados e as limitações. Revise as minutas jurídicas, o controlador e os canais oficiais antes de publicar.

`pnpm test:auth` verifica localmente os fluxos de conta com um provedor simulado. `pnpm test:db` aplica as migrations em PostgreSQL embarcado e verifica as permissões. O projeto hospedado e a entrega de e-mail permanecem pendentes até que exista um ambiente Saints acessível.
