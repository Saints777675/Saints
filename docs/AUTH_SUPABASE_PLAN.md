# Plano de validação do Supabase Auth na Saints

O fundador dispensou a confirmação por e-mail de novos cadastros em 31/12/2026. O plano abaixo registra a investigação anterior. A recuperação de senha ainda depende do envio de e-mail.

Em seguida, o fundador autorizou zerar as contas hospedadas e ampliar os limites de autenticação. O resultado atual e o teste local constam em [MVP.md](MVP.md#cadastro-e-capacidade-de-autenticação--31-de-dezembro-de-2026). As etapas de confirmação por e-mail abaixo são históricas e não são requisito do cadastro atual.

O objetivo é confirmar que uma conta criada na Saints recebe o e-mail de verificação, consegue confirmar o endereço e entra no fluxo do estúdio.

## 1. Validar o envio no Supabase

- Salvar no painel o remetente, o usuário SMTP e uma senha de app válida da mesma conta Google. A última tentativa registrada falhou com o erro SMTP `535 5.7.8`.
- Confirmar os redirecionamentos locais para `/auth/confirm` e recuperação no projeto Saints.
- Criar uma conta de teste, localizar a mensagem no Gmail, abrir o link no fluxo de teste e verificar a entrada na Saints.

## 2. Conferir a integração local

- A URL do projeto e a chave publicável fornecidas coincidem com a configuração de `.env.local`. Os dois pacotes do guia já estão declarados em `package.json` com versões fixadas pelo pnpm.
- Usar `src/lib/auth.ts` como cliente no servidor e `src/proxy.ts` para renovar a sessão. O aplicativo já usa esses módulos nas rotas de conta. O exemplo da tabela `todos` serve como demonstração independente do guia.
- Verificar `pnpm env:check local`, cadastro, confirmação, login e sessão na prévia. Ajustar os arquivos existentes se os testes mostrarem uma falha.

O trabalho termina quando o Gmail recebe a mensagem e o link gera uma sessão válida na Saints.

## Resultado da validação

- `pnpm env:check local` passou. As duas dependências estão instaladas e a prévia local exibiu o botão Criar conta habilitado.
- O novo cadastro pela API de autenticação retornou HTTP 500 ao enviar a confirmação. Os logs registraram rejeição SMTP `535 5.7.8` e a busca na caixa de teste não encontrou a mensagem.
- A rota local encaminhou uma solicitação sem token à página de confirmação inválida. O teste com um link entregue pelo Gmail segue pendente.
- `pnpm test:auth studio-access.spec.ts` passou com o provedor simulado, incluindo confirmação, criação de sessão e acesso ao estúdio.
