# Execução local contínua no Windows

Abra `http://localhost:3000` neste computador. A tarefa **Saints Local** inicia o site e o backend da Saints IA após o login no Windows, sem limite de tempo de execução e sem depender do VS Code ou do Codex abertos. Os dois serviços escutam em `127.0.0.1`. O Supabase e o provedor da IA precisam de internet.

Para manter o serviço acessível continuamente, mantenha o computador ligado e acordado, com a sessão do Windows iniciada. A tela pode ser bloqueada. Depois de reiniciar o PC, entre no Windows para que a tarefa volte a executar.

## Operação

- `Get-ScheduledTask -TaskName 'Saints Local'` mostra o estado da tarefa.
- Para manutenção, use `Disable-ScheduledTask -TaskName 'Saints Local'` e depois `Stop-ScheduledTask -TaskName 'Saints Local'`.
- Para retomar, use `Enable-ScheduledTask -TaskName 'Saints Local'` e `Start-ScheduledTask -TaskName 'Saints Local'`. Enquanto habilitado, o agendamento verifica a cada minuto se precisa iniciar o supervisor.
- `%LOCALAPPDATA%\Saints\Local\logs` contém a saída dos serviços e `supervisor.log` registra partidas, falhas e tentativas de recuperação.
- `http://localhost:3000/healthz` verifica o site. `http://127.0.0.1:8000/ready` verifica se o backend está configurado e responde.

## Instalação em outro computador

Extraia a versão em um diretório permanente do usuário, como `%LOCALAPPDATA%\Saints\Local\release`. Configure os arquivos `.env.local` e `backend\.env` conforme [Homologação](HOMOLOGACAO.md) e [Saints IA](SAINTS_AI.md). Use `http://localhost:3000` para `SITE_URL` e `FRONTEND_ORIGIN`, e `http://127.0.0.1:8000` para `SAINTS_AI_BACKEND_URL`. Restrinja o acesso aos dois arquivos de configuração à conta que executa o aplicativo.

Na pasta `release`, instale com `pnpm install --frozen-lockfile`, valide com `pnpm env:check local` e compile com `pnpm build`. Prepare o backend com `uv sync --project backend --locked --no-dev --python 3.12`. Por fim, execute `./scripts/saints-local.ps1 -Mode Register -NodePath 'C:\caminho\para\node.exe'`, usando um caminho permanente para o Node.js 24. Use um PowerShell com política que permita executar o script local. A tarefa é registrada para a conta atual.

## Verificação

Em 1º de dezembro de 2026, `pnpm env:check local` e `pnpm build` passaram. `pnpm smoke:preview http://localhost:3000` verificou as seis rotas públicas e protegidas previstas. O backend respondeu `ready` e a API privada retornou `401` sem sessão. As portas 3000 e 8000 ficaram restritas ao loopback.

Os processos foram interrompidos durante a verificação do supervisor e retomaram no mesmo endereço. O teste verificou a tarefa do Windows em uma sessão ativa. O reinício completo do computador ficou fora do teste.

## Preparar o PC e o notebook para usar a mesma conta

Em cada computador, instale Node.js 24, pnpm 11.25.0, Git, uv e Python 3.12 pelo uv. Autentique o Git na sua conta autorizada no GitHub. No PowerShell, use uma pasta fora do OneDrive ou Dropbox e clone o repositório se ainda não houver uma cópia nesse local.

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\Projetos"
Set-Location "$env:USERPROFILE\Projetos"
git clone https://github.com/Saints777675/Saints.git
Set-Location Saints
git rev-parse HEAD
node --version
pnpm --version
uv python install 3.12
pnpm install --frozen-lockfile
uv sync --project backend --locked --python 3.12 --no-dev
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Selecione o commit aprovado nos dois computadores. Aponte `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_URL` para o projeto Saints `bomqrpaxtgnosjhsfgzg`. Use a chave publicável do mesmo projeto no Next.js e FastAPI. Defina `SITE_URL` e `FRONTEND_ORIGIN` como `http://localhost:3000` e `SAINTS_AI_BACKEND_URL` como `http://127.0.0.1:8000`. Use o mesmo segredo de gateway nos dois arquivos de um aparelho e gere outro para o segundo aparelho. Coloque uma chave Gemini nova apenas em `backend/.env` pelo editor ou cofre local. Para gravar histórico, habilite `AI_PERSISTENCE_ENABLED=true` apenas após aplicar as migrations aprovadas.

```powershell
pnpm env:check local
pnpm build
```

Execute o backend e o site em terminais separados a partir da raiz do repositório.

```powershell
uv run --locked --no-dev --directory backend python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1 --no-access-log
```

```powershell
pnpm start --port 3000
```

Confira `http://127.0.0.1:8000/ready` e execute `pnpm smoke:preview http://localhost:3000`. Entre com sua conta Saints separadamente em cada navegador. Se usar a tarefa agendada, aponte-a para a cópia permanente e execute o roteiro de registro acima em cada computador.

Antes de editar, execute `git status` e, com o checkout limpo, `git pull --ff-only`. Antes de trocar de aparelho, revise, faça commit e envie a branch aprovada. Se o pull detectar divergência, confira `git log --oneline --left-right 'HEAD...@{upstream}'` e preserve as alterações em uma branch local antes de reconciliar os commits. Confirme o mesmo `git rev-parse HEAD` nos dois aparelhos.

### Aceite nos dois aparelhos

1. Com o notebook desligado ou seus serviços parados, abra o PC, entre e crie um orçamento fictício, um projeto e uma conversa salva. Pare os dois serviços do PC, abra o notebook e verifique os registros.
2. Ainda com o PC parado, agende um retorno e crie outro projeto e outra conversa no notebook. Pare o notebook, reabra o PC e confirme as mudanças.
3. Na aba de origem de projetos locais, use a prévia e confira as contagens. Confirme a importação após aprovar os dados reais. Reabra o notebook e verifique os vínculos importados.
4. Verifique a ausência de conversas temporárias no outro aparelho e registre o commit e o resultado de cada aparelho. Cada execução depende do próprio computador e da conexão com Supabase e o provedor da IA.

### Inventário de sincronização

| Dados | Origem e estado verificado |
| --- | --- |
| Contas, organizações e CRM | Supabase Saints. O PC usa esse projeto no Next.js e no FastAPI. Cada navegador cria sua própria sessão. |
| Histórico, mensagens e preferências da IA | A migration de histórico existe no Git. Ela ainda não apareceu na lista de migrations do Supabase Saints. O serviço do PC está com a persistência da IA desligada. |
| Projetos e vínculos da IA | Antes desta entrega, a organização dos chats era mantida por conta no armazenamento da aba. A nova migration e o fluxo de importação foram preparados localmente. |
| Conversas temporárias e exemplos do CRM | Permanecem no navegador por design. Dados de uma aba encerrada podem ter sido descartados pelo navegador. |
| Arquivos e anexos | O repositório inclui os arquivos estáticos da aplicação. O Supabase Saints tem zero buckets e objetos, e o fluxo atual de CRM e IA não recebe anexos. |
| Preferências de cookies | Ficam em cada navegador. |

### Aplicação remota pendente de aprovação

O alvo do código é uma branch de revisão em `Saints777675/Saints`. O alvo do banco é o projeto **Saints** `bomqrpaxtgnosjhsfgzg`. A sequência pendente é `20261130105521_saints_ai_history`, `20261203110000_follow_up_indexes` e `20261203150000_ai_projects`. A sequência acrescenta histórico com isolamento por conta, índices de retornos e projetos com seus vínculos. A criação dos índices pode disputar recursos com acessos ao CRM. Confira backup e recuperação disponíveis antes de aplicar.

Prepare a recuperação mantendo o commit anterior disponível e a persistência da IA desligada até o aceite. Se for preciso voltar a versão do app, mantenha as tabelas e os dados novos. Faça qualquer correção de banco por migration subsequente. A importação de dados reais depende da aprovação própria e da confirmação na aba de origem.
