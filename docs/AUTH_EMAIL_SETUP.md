# Contas e confirmação de e-mail

A Saints já usa o Supabase Auth para cadastro, login, recuperação de senha e confirmação de endereço. O link de confirmação aponta para `/auth/confirm`, troca o token por uma sessão segura e leva o usuário ao onboarding do estúdio.

## Gmail pelo Supabase

O envio deve ser configurado no projeto Supabase, sem colocar senha ou chave no Git:

1. Ative a verificação de e-mail em **Authentication → Providers → Email**.
2. Em **Authentication → SMTP**, informe o SMTP do Gmail ou Google Workspace.
3. Use uma senha de app do Google (não a senha normal da conta) e o endereço remetente verificado.
4. Cadastre `http://127.0.0.1:3258/auth/confirm` para desenvolvimento e a URL HTTPS real em **URL Configuration → Redirect URLs**.
5. Defina `SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` no ambiente local. Nunca grave `SMTP_PASS` ou chaves de serviço no repositório.

Na tela `/verify-email`, o usuário pode informar o endereço e pedir o reenvio da confirmação. O fluxo respeita o limite de tentativas do Supabase e informa o usuário para verificar também o spam.
