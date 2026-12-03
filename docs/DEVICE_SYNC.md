# Sincronização entre PC e notebook

O GitHub privado é a referência do código. O Supabase aprovado é a referência dos dados compartilhados. Cada aparelho configura as próprias credenciais e recria dependências do Node.js e do Python pelos arquivos de lock. Confirme o commit usando `git rev-parse HEAD` em ambos.

1. Verifique `git status --short --branch` no aparelho de origem. Preserve alterações em uma branch antes de mudar de versão. Envie a branch validada conforme a autorização do ambiente.
2. No segundo aparelho, use `git fetch origin`, inspecione a diferença e faça atualização com `git merge --ff-only origin/<branch>` quando o histórico for linear. Se houver divergência, preserve a branch local e revise os commits antes de integrar.
3. Instale com Node.js 24, pnpm 11.25.0 e Python 3.12. Execute `pnpm install --frozen-lockfile` e `uv sync --directory backend --python 3.12 --locked`.
4. Configure os dois arquivos de ambiente a partir dos exemplos. Use o mesmo projeto Supabase aprovado nos dois aparelhos, com credenciais e segredo de gateway instalados localmente. Rode `pnpm env:check local` e `pnpm build`. Use o procedimento da tarefa do Windows ou inicie os dois serviços em terminais separados. [Execução e portas](EXECUCAO_LOCAL.md)
5. Compare as migrations aplicadas com a pasta `supabase/migrations`. Valide em homologação antes de aplicar em outro ambiente. Confira cadastro, oportunidade e proposta no segundo aparelho com uma conta própria para teste e o primeiro serviço desligado. Faça a verificação nos dois sentidos.

Dependências geradas, arquivos de ambiente, backups e credenciais permanecem no aparelho correspondente. A preparação do código foi verificada no PC. A sessão física no notebook e a persistência da IA entre aparelhos aguardam acesso e configuração do banco.

## Recuperação

Confira no Dashboard o histórico de backups e o tipo de restauração disponível no plano antes de alterar o schema hospedado. No plano gratuito, prepare uma exportação lógica protegida fora do Git e da pasta compartilhada. Guarde o commit, a lista de migrations e o horário da exportação. Ensaie a restauração em um projeto isolado aprovado com dados fictícios, confira usuários, organizações, registros e RLS e anote tempo e perda máxima aceitáveis. Use o procedimento oficial de dump e restauração para o tipo de conexão do projeto. [Backups do Supabase](https://supabase.com/docs/guides/platform/backups)
