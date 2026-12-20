# Preparação para Cloudflare Workers

O projeto recebeu configuração inicial do OpenNext e Wrangler. A compilação Next.js e a verificação de tipos incluída no build passaram. A geração do pacote Cloudflare falhou no Windows com EPERM ao criar um link simbólico. O WSL não está instalado. O suporte do OpenNext ao proxy Node.js do Next.js 16 é experimental e precisa ser validado com as rotas privadas.

Comandos executados: `pnpm add -D @opennextjs/cloudflare wrangler`, `pnpm approve-builds esbuild workerd` e `pnpm exec opennextjs-cloudflare build`. Nenhum Worker ou migration remota foi criado.

Após a geração e criação do Worker, configure em Workers & Pages, Settings, Variables and Secrets: `SITE_URL` com a origem HTTPS do Worker, `SITE_ENVIRONMENT` como `production`, `SITE_INDEXING_ENABLED` como `false`, `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. As variáveis de IA dependem da configuração do backend e do provedor. Insira segredos diretamente no painel como Secret. Configure a URL e os redirecionamentos de autenticação no Supabase e confirme o estado das migrations antes de validar contas reais.

Pendências: gerar o bundle em ambiente com suporte a links simbólicos, publicar o Worker, configurar os serviços, testar autenticação, isolamento, agenda e IA no ambiente hospedado e registrar resultados.

## Continuação local

Após a ativação informada do Modo de Desenvolvedor, `pnpm build:cloudflare` compilou o Next.js e passou pela verificação de tipos, mas a geração do bundle continuou falhando com `EPERM` na criação de link simbólico. `pnpm lint` passou. A prévia local foi iniciada com `pnpm start --port 3235`: home, estética automotiva e login responderam HTTP 200, e `/app` redirecionou para o login. Nenhum deploy foi realizado. A prévia utiliza o servidor Next.js local, e o pacote Cloudflare permanece sem validação.
