# Codex Smart Router

Em um PowerShell no projeto, execute `smart-codex --dry-run "revisar ortografia do README"` para consultar a seleção e retire `--dry-run` para executar. `--eco`, `--balanced` e `--quality` escolhem a categoria inicial. `--model ID --effort high` fixa o modelo. `--read-only` seleciona sandbox de leitura para análise. Use `--status`, `--stats`, `--config` e `--help` para consultar o estado. Cada execução imprime sua seleção e anuncia a mudança em relação à tentativa anterior registrada.

Requer Windows, Python 3.10+, .NET Framework com compilador e Codex CLI com os comandos disponíveis em `codex debug models --help` e `codex exec --help`. Usa login ChatGPT e os níveis efetivamente anunciados pelo catálogo. A seleção real depende da conta. O roteamento ocorre nas execuções iniciadas pelo comando. Não foi identificada uma interface pública para interceptar cada mensagem digitada no chat do aplicativo. [Execução do CLI](https://developers.openai.com/codex/noninteractive/) · [Skills](https://developers.openai.com/codex/skills/)

Instale ou atualize com `.\install.ps1` no diretório fonte. O programa fica em `%LOCALAPPDATA%\CodexSmartRouter`. O instalador preserva configurações editadas e salva o PATH anterior. Abra um terminal que tenha recebido o novo PATH, ou invoque o executável pelo caminho completo. Para remover use `.\uninstall.ps1`. A remoção conserva arquivos editados, o backup do PATH e o histórico de contadores em `%LOCALAPPDATA%\CodexSmartRouterData`.

O classificador usa termos, tamanho e arquivos mencionados. Ajuste as três configurações JSON mostradas por `--config`. O limite padrão é duas tentativas, com teto de três. Só uma falha de teste reconhecida pode disparar outra execução. Erros de CLI, infraestrutura e autenticação interrompem a tarefa. O diretório atual conserva o trabalho entre tentativas. A próxima tentativa recebe o pedido e o nome da validação pendente. Revise o diff antes de aceitar alterações. Execute apenas em projetos confiáveis. Scripts definidos no projeto passam pelo sandbox do Codex. Projetos sem verificações reconhecidas exigem revisão manual. O modo de leitura devolve a resposta para inspeção.

As métricas locais guardam modelo, esforço, resultado e contadores disponibilizados pelo CLI. Entrada em cache já integra a entrada total. Tokens não medem saldo nem economia de franquia Plus. A ferramenta não grava prompts ou respostas em seus próprios logs.


Nesta instalação, o CLI 0.171.0-alpha.13.2 confirmou autenticação pelo ChatGPT. O sandbox de validação devolveu “app runtime provisioning service is unavailable”. As verificações externas de projetos ficam pendentes até que esse serviço esteja disponível. O roteador encerra a tentativa quando detecta essa condição.
