# Cadastro automotivo com acesso imediato

## Resultado local

O cadastro com sessão imediata cria `personal_workspaces` para o próprio usuário, permitindo que o trigger existente crie a organização e o vínculo `owner`. Com o padrão de segmento automotivo, o navegador segue direto para `/app?organization=<id>`. O login faz o mesmo provisionamento se a conta ainda não tiver espaço. A tela `/app` deixou de prometer ativação pela equipe Saints quando o segmento não está disponível.

Arquivos principais: `src/features/account/actions.ts`, `src/server/modules/organizations/bootstrap.ts`, `src/app/app/layout.tsx`, `src/features/workspace/WorkspaceTools.tsx`, `tests/auth/registration-capacity.spec.ts`, `tests/fixtures/supabase.mjs`, `supabase/migrations/20261231120000_automotive_self_serve.sql` e `supabase/tests/automotive-self-serve.test.mjs`. A migration atribui o segmento somente a organizações anteriores que ainda têm vínculo `owner` com o proprietário do workspace; não cria associação de terceiros.

## Ambiente hospedado

Antes da atualização, o projeto Supabase Saints tinha sessão, workspace, organização e vínculo de Dono para a conta atual, mas não tinha `organizations.segment`; o histórico remoto terminava em `20261128153000_crm_pilot_workflow`. Após autorização específica do fundador, as 30 migrations pendentes foram aplicadas em ordem. O conector gerou versões temporárias no histórico; cada registro foi alinhado à versão e ao nome do arquivo local após aplicação bem-sucedida. A comparação final encontrou 36 migrations locais e 36 remotas, sem divergências.

O banco hospedado confirmou uma conta, um workspace, uma organização, um vínculo e o segmento `estetica_automotiva`. A verificação de saúde crítica da Supabase não apresentou ocorrências. A sessão já aberta passou da tela de ativação para o painel **Hoje** após recarregar `/app`; Agenda, Orçamentos, Clientes e veículos, Saints IA e Configurações carregaram os títulos esperados sem mensagem de erro. Esses acessos foram somente de leitura; operações de gravação com dados reais não foram executadas.

## Verificações

| Comando | Resultado |
| --- | --- |
| `pnpm test:auth registration-capacity.spec.ts` | Passou: cadastro direto no estúdio, saída, e-mail existente e nova entrada com provedor local simulado. |
| `node --test supabase/tests/automotive-self-serve.test.mjs` | Passou: associação de estúdio existente, preservação de organização sem proprietário correspondente e repetição idempotente. |
| `pnpm test:db` | 22 testes passaram. A expectativa antiga de remarcação foi alinhada ao estado `cancelled` usado pelo banco. |
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | Passaram. A busca no toolbar voltou a ser exibida, removendo três erros de tipo anteriores. |
| `git diff --check` | Sem erros; apenas avisos de conversão de fim de linha do Git no Windows. |

Nova criação direta e login após sair foram cobertos no provedor local simulado. A conta hospedada existente foi verificada com sessão já aberta; não foi encerrada para evitar exigir uma nova senha ao fundador. O cadastro de um segundo usuário real e mutações operacionais hospedadas continuam sem teste nesta entrega.
