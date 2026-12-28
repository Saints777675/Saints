# Saints IA com Gemini

## Escopo da conversa geral

A Saints IA em `/app/assistant` responde sobre diferentes assuntos e nichos, inclusive fora da plataforma, de acordo com seus limites de segurança e conhecimento. **Testar minha IA** e **Atendimento** aplicam as regras do atendimento e o perfil da empresa selecionada.

## Arquitetura

O FastAPI também limita solicitações nos últimos 30 dias. Os valores padrão são 300 por conta e 1.200 por processo, configuráveis no arquivo de ambiente do backend. As janelas em memória se reiniciam com o processo. A reserva SQL atual cobre minuto e dia por conta quando a persistência está ligada. Uma cota mensal compartilhada entre processos e persistente ainda depende de medição e armazenamento comuns.

A prévia pública usa os limites padrão do backend. O acesso à geração continua restrito a contas autenticadas e sujeito à franquia do projeto no provedor.

`src/` mantém o Next.js, as rotas do produto e a interface da Saints. `backend/app/` reúne configuração, autenticação, conversas, cotas e o adaptador Gemini em FastAPI. A interface usa `/app/assistant` e acessa só a rota de mesma origem `/api/v1/assistant/gemini/*`. Ela encaminha o JWT validado pelo Next.js para o serviço de loopback. O FastAPI valida a assinatura pelo SDK do Supabase, usa JWKS quando aplicável e confere emissor, audiência, papel e expiração.

O provedor de IA recebe texto e devolve blocos de resposta. Pedidos sobre retorno, orçamento ou negociação podem abrir o painel **Ações da Saints**. Ali, a pessoa seleciona o registro, revisa a ação e confirma a gravação pelos controles do CRM. A aplicação valida o papel na organização e a revisão do orçamento. As propostas usam o editor existente e os dados dos controles não são enviados ao provedor.

### Contratos e dados

| FastAPI | Métodos | Resultado |
| --- | --- | --- |
| `/health`, `/ready` | GET | Disponibilidade do processo e configuração mínima |
| `/api/v1/ai/chat`, `/api/v1/ai/chat/stream` | POST | Resposta JSON ou eventos SSE de andamento, texto, conclusão e erro |
| `/api/v1/ai/chat/progressive` e `/api/v1/ai/chat/progressive/{id}` | POST, GET, DELETE | Inicia uma resposta, consulta os trechos gerados ou encerra o processamento com sessão e escopo de usuário |
| `/api/v1/conversations` | GET, POST | Histórico paginado e criação de conversa |
| `/api/v1/conversations/{id}` | GET, PATCH, DELETE | Consulta, edição do título e exclusão |
| `/api/v1/conversations/{id}/messages` | GET | Mensagens paginadas |
| `/api/v1/ai/preferences` | GET, PATCH | Histórico e contexto controlados pela conta |
| `/api/v1/ai/usage` | GET | Uso da janela do processo e limites individuais |

A migration `20261130105521_saints_ai_history.sql` acrescenta `ai_conversations`, `ai_messages`, `ai_preferences` e o registro privado `ai_rate_limits`. A leitura e a exclusão usam o proprietário autenticado. A gravação de mensagens exige uma conversa da mesma conta e a opção de salvar ativa. Excluir uma conversa remove suas mensagens. O modelo finaliza o par pergunta–resposta antes de gravar. A cota persistente usa uma operação atômica limitada ao titular e não recebe timestamps nem métricas do navegador.

### Configuração local no Windows

O FastAPI carrega `backend/.env` a partir da pasta que contém `backend/app`, independentemente do diretório de execução. Insira `GEMINI_API_KEY` nesse arquivo no editor. Use uma credencial nova de um projeto marcado como **Free** no Google AI Studio. Variáveis do processo têm precedência sobre o arquivo. A chave do Supabase no backend deve ser publicável ou anon. Mantenha a chave do Gemini fora de `.env.local`, de variáveis `NEXT_PUBLIC_*` e do Git.

Os projetos pertencem à conta Saints e são compartilhados entre os aparelhos com a migration `20261203150000_ai_projects.sql`. Ao abrir ou recarregar a Saints IA, o aplicativo busca a versão salva. O Next.js lê e grava projetos pelo endpoint `/api/v1/assistant/projects`. O FastAPI serve histórico, mensagens e preferências. O banco exige a mesma conta no vínculo entre projeto e conversa.

Na aba antiga, abra **Histórico** e escolha **Prévia da importação desta aba**. A prévia lista contagens de novos projetos, vínculos com conversas já salvas, itens existentes e conflitos. A confirmação preserva o conteúdo original no navegador e os vínculos já definidos no Supabase. Os projetos antigos não continham datas, portanto o banco registra a data da importação. Alterar um vínculo preserva as datas da conversa. Conversas temporárias ficam na aba de origem. Se a aba já foi fechada e os dados desapareceram, não há como recuperá-los por este fluxo.

1. Instale as dependências com `pnpm install --frozen-lockfile` e `uv sync --project backend --locked`.
2. Use `backend/.env.example` como referência para `backend/.env`. Configure `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e um `SAINTS_AI_GATEWAY_SECRET` de pelo menos 32 caracteres. Restrinja o arquivo ao usuário que executa o backend.
3. No arquivo ignorado `.env.local` do Next.js, configure o mesmo segredo do gateway e `SAINTS_AI_BACKEND_URL=http://127.0.0.1:8000`. Mantenha as variáveis de sessão já usadas pela Saints. O `SITE_URL` local deve coincidir com `FRONTEND_ORIGIN` do backend.
4. Inicie o FastAPI com `uv run --locked --directory backend python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1 --no-access-log`. Use `pnpm dev` para a Saints, entre na sua conta e abra **Saints IA**.
5. Com a migration aplicada no Supabase autorizado de homologação, defina `AI_PERSISTENCE_ENABLED=true` no backend e reinicie. Antes dessa etapa, o modo local pode responder com Gemini em chats temporários.

`/ready` indica presença das configurações necessárias. Para testar a API real, confirme o plano Free, salve a chave e rode `uv run --locked --directory backend python -m app.check_gemini --confirm-free-project`. O comando envia um texto fictício pelo SDK, limita a saída a 64 tokens e tem prazo total de 15 segundos. Ele informa o status sem mostrar a resposta, a credencial ou o erro bruto. Para validar pelo site, reinicie o serviço, entre com uma sessão autorizada e envie um texto fictício em um chat temporário. Registre se houve resposta e o código apresentado em caso de falha.

Para usar o hook local, instale Gitleaks no PATH e configure o repositório com `git config --local core.hooksPath .githooks`. O GitHub Actions verifica segredos e dependências e executa os testes com credenciais fictícias. O lockfile Python fica em `backend/uv.lock`.

### Prévia HTTPS autorizada

Use `SITE_ENVIRONMENT=preview` e o valor HTTPS exato de `SITE_URL`. Para habilitar o chat, configure `SAINTS_AI_PUBLIC_PREVIEW=1`, a URL de loopback do FastAPI (`SAINTS_AI_BACKEND_URL`) e um segredo privado compartilhado (`SAINTS_AI_GATEWAY_SECRET`). Inicie o FastAPI em `127.0.0.1` com o mesmo segredo e com `FRONTEND_ORIGIN` igual a `SITE_URL`. O túnel deve apontar apenas para o Next.js. O backend confere a origem, o segredo e a sessão a cada chamada.

A prévia consulta o progresso em JSON e exibe os trechos à medida que chegam. O Quick Tunnel não suporta o transporte SSE usado no ambiente local. **Interromper** encerra a leitura e solicita o cancelamento no servidor. Para reproduzir as consultas localmente, use `SAINTS_AI_TRANSPORT=poll`. [Limitações do Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/#limitations)

Na prévia de validação do Gemini, o Next.js usa a sessão Supabase e a origem HTTPS do túnel. O FastAPI usa seu arquivo local de configuração, com persistência e personalização desativadas na prévia. A limitação da prévia é por processo, com 3 solicitações por conta em 24 horas, 6 no total em 24 horas e uma geração simultânea. O tráfego externo chega somente ao Next.js. Ao reiniciar o túnel, revise o novo endereço e as origens autorizadas no Supabase antes de testar os fluxos de recuperação e cadastro.

### Uso, privacidade e limites

- A configuração inicial usa `gemini-3.1-flash-lite`, elegível à camada gratuita na documentação consultada. A franquia efetiva depende do projeto do Google AI Studio. O aplicativo sinaliza HTTP 429 e limita entradas a 8.000 caracteres, saídas a 1.024 tokens, contexto a 12 mensagens recentes e a 12.000 caracteres no total, geração a 30 segundos, cada conta a 5 chamadas por minuto e 30 por dia e a instalação a 10 por minuto e 60 por dia. A concorrência padrão é de dois chats simultâneos, no máximo um por conta. O limite global é por processo e assume um worker local. Uma falha 5xx transitória pode provocar uma única repetição antes do primeiro trecho recebido. [Preço e elegibilidade](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite)
- O formulário informa sobre o processamento externo junto ao botão **Enviar**. O clique de envio inicia o processamento daquela mensagem. O servidor bloqueia padrões conhecidos de contatos, números longos e credenciais. O filtro tem cobertura parcial. Use casos fictícios no modo gratuito. A Google informa que conteúdo e respostas da camada não paga podem ser usados para melhorar serviços. [Termos do Gemini](https://aistudio.google.com/docs/terms)
- O contexto da agenda inclui apenas contagens, limitadas aos registros que a agenda recupera por grupo e espaço. O histórico é opcional, fica disponível até exclusão pela conta e desativar o salvamento preserva os registros anteriores. Com a migration de cota mensal, registros de reserva da conta com mais de 30 dias são limpos na próxima reserva. Os logs operacionais registram duração e contagens de tokens de entrada, saída e raciocínio quando o provedor as informa.
- A prévia salva conversas concluídas e a organização por projetos no armazenamento da aba, separado por conta. **Novo chat** preserva as conversas anteriores. **Limpar conversa** pede confirmação e exclui a selecionada. O armazenamento da aba mantém dados após recarregar e é temporário ao fechar. Nos ambientes com histórico no Supabase, novas contas têm salvamento ativo por padrão. A configuração prévia de cada conta é preservada. A sincronização de histórico entre dispositivos depende da migration autorizada. Projetos são locais à aba.

### Verificações

Use `uv run --directory backend python -m pytest -q` para o backend, `pnpm test:db` para o banco e `pnpm test:gemini` para o fluxo de navegador com autenticação simulada e provedor fictício. Ruff, Bandit, pip-audit e Gitleaks integram o roteiro de segurança.

Na validação local de 30/11/2026, passaram 44 testes de navegador em Chrome, Edge, Firefox e WebKit, 9 de autenticação com provedor simulado, 1 do chat, 11 testes unitários, 6 do backend e 2 de banco com isolamento em PGlite. O teste do chat verificou 390, 768 e 1440 px, a análise axe, interrupção, bloqueio de endereço de e-mail e reabertura e exclusão do histórico. Lint, tipagem no build e auditorias de dependências também passaram. Gitleaks verificou o histórico do Git e os arquivos de trabalho elegíveis para versionamento.

No percurso manual com dados fictícios, foi possível cadastrar um orçamento, reagendar um retorno, localizar o pedido pela agenda, salvar e reencontrar a proposta. Foram revisados a navegação móvel, o foco e os estados de envio e erro. Uma pergunta fictícia enviada pelo site local recebeu resposta real do provedor. A aplicação não exibiu dados da agenda nesse envio.

O ambiente local conectado usa conversas temporárias. A persistência foi testada com banco e autenticação de teste. A migration aguarda homologação remota, incluindo a execução das políticas em um Supabase autorizado. As verificações em telas pequenas foram feitas por emulação.

Para o checklist completo de ativação controlada em homologação (`staging`), trava de `SITE_ENVIRONMENT` em `gemini-gateway.ts`, cota de mídia, erro limpo `503` e auditoria `organization_ai_tool_audits`, consulte [Ativação controlada da Saints IA em staging](ai/AI_STAGING_ACTIVATION.md).
