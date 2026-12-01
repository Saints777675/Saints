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
