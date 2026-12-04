# Arquitetura, personalidade e contexto

O navegador usa a API de mesma origem. O Next.js valida origem, corpo, métodos e sessão. O FastAPI valida a identidade novamente e encaminha apenas contexto necessário ao adaptador. A API do banco usa a sessão do usuário, com RLS para perfis, memórias, projetos, conversas e avaliações. Nenhuma dessas operações requer uma credencial administrativa.

## Provedor e roteamento

O contrato `Provider.stream` recebe mensagens e um `GenerationContext`. O Gemini continua sendo o adaptador ativo e usa o modelo configurado na lista revisada. Rápido, Equilibrado e Avançado selecionam níveis suportados de esforço no mesmo modelo. Automático considera o tamanho do contexto. Os modos não trocam o modelo nem ativam cobrança. Outros provedores precisariam implementar o contrato e passar pela matriz de testes. [Níveis de esforço do Gemini](https://aistudio.google.com/docs/thinking)

O prompt `saints-2` combina regras estáveis com preferências por enumeração. Assistente, Foco, Estratégia, Criação, Análise e Executivo mudam a forma de responder. Idioma, tom e detalhe são preferências da conta. Nenhuma preferência concede acesso. O provedor recebe instruções de personalidade e dados de memória em campos distintos. A aplicação transmite apenas texto de resposta e estados operacionais, com sumários de raciocínio desligados.

## Conversas, memória e cotas

- Conversas persistentes pertencem ao usuário. A busca no servidor filtra pelo título, com paginação e opção de ver arquivadas. A avaliação se vincula a uma resposta existente e é apagada com a conversa.
- Memórias são notas adicionadas deliberadamente, com categorias de preferência, objetivo, procedimento e projeto. O usuário controla consentimento, edição e exclusão. Desativar memória interrompe a recuperação e mantém as notas para gerenciamento. Notas de outro projeto ficam fora da consulta de contexto. Uma conversa recém-criada usa somente memórias gerais até ter um projeto associado no banco.
- A busca de contexto compara termos e recência, com até três memórias e orçamento de mil caracteres. O banco limita a conta a cem notas e bloqueia duplicatas do mesmo conteúdo, categoria e projeto. A interface filtra as notas carregadas. A base de histórico recente tem seu próprio opt-in. Notas e histórico permanecem desativados em conversas temporárias.
- A reserva SQL existente aplica limites por conta em minuto, 24 horas e 30 dias e mantém a deduplicação no banco. Registros vencidos são removidos na próxima reserva da conta. Há também cotas e concorrência por processo. Tokens retornados pelo provedor são métricas operacionais. Uma reserva por tokens compartilhada entre processos e sua reconciliação exigem persistência e um contrato confiável de medição.

## Segurança e módulos avançados

Memória e conteúdo gerado são dados não confiáveis. As respostas renderizam uma lista restrita de elementos Markdown. O texto do modelo não executa tarefas ou comandos. Os totais da agenda são opcionais e agregados, com autorização no CRM. Preparação de propostas e atualizações de retorno usam os controles do CRM, que mantêm verificação de papel, revisão e confirmação. A interface preserva o acesso a esses controles sem depender da conexão ao provedor. [Riscos de IA generativa do OWASP](https://genai.owasp.org/top-10-for-llm-applications-2026/)

Para agentes e automações, antes de ativar execução, é necessário um executor persistente com registro por organização, limites, cancelamento, tentativas idempotentes, expiração e autorização reavaliada na execução. Ferramentas sensíveis exigem parâmetros fixados no pedido de confirmação, validade curta e consumo único. Para documentos, publique apenas depois de definir armazenamento privado, limites de mídia e tamanho, isolamento, avaliação de conteúdo e exclusão em cascata. A aquisição de dados externos e o agendamento não estão habilitados.

## Ativação

A prévia usa a base autenticada de ajuda e mantém a experiência de chat compartilhada. O provedor externo depende de uma chave substituta instalada no backend e de autorização para o ambiente. Aplique as migrations incrementais em homologação na ordem e só então ative `AI_PERSISTENCE_ENABLED` e `AI_PERSONALIZATION_ENABLED`. As flags são do servidor. A persistência legada pode continuar com personalização desligada. [Operação da Saints IA](../SAINTS_AI.md)
