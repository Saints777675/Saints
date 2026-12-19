# Saints IA · Progresso da Etapa 05

## Entrega 4 · Escopo da conversa geral

O prompt da conversa geral agora explicita que perguntas de qualquer assunto ou nicho são bem-vindas, incluindo temas fora da Saints. O Atendimento e o simulador continuam com as instruções de inferência do perfil comercial. Os atalhos para atendentes consultam o perfil diretamente e geram um rascunho editável. [Guia da Saints IA](../SAINTS_AI.md#escopo-da-conversa-geral)

## Entrega 3 · Lead quente e transbordo humano

O Atendimento reutiliza a classificação estruturada e o perfil comercial da Entrega 2 em uma rota interna do FastAPI. O banco decide se a resposta pode entrar no histórico pela revisão e pelo estado da conversa. A validação integra o transporte local simulado e a nova fila por organização. [Arquitetura do transbordo](../BACKEND_ARCHITECTURE.md#atendimento-e-transbordo-humano)

## Entrega 2 · Testar minha IA

O painel de Minha Empresa usa o roteamento autenticado e o adaptador atual da Saints IA com contexto comercial da organização ativa. O modo de simulação mantém o histórico na aba, tem limites próprios e grava somente a adoção em uma tabela privada. [Arquitetura e telemetria](../BACKEND_ARCHITECTURE.md#testar-minha-ia)

A homologação desta entrega usa perfis fictícios, PostgreSQL embarcado e o FastAPI local com modelo de teste. A ativação hospedada depende da migration de telemetria e de um ambiente autorizado. Use `git rev-parse HEAD` na branch `entrega2/testar-minha-ia` para identificar a versão validada.

## Base e escopo

- Branch `codex/saints-ai-engine`, separada da entrega anterior. Base validada `03b0a8c`.
- O protocolo novo orienta a Etapa 05. A arquitetura, as restrições de implantação e os módulos do Master Prompt V2.0 e V2.1 continuam aplicáveis.
- A referência visual orienta a composição, com área inicial central, navegação lateral e caixa de mensagem de largura contida. O acabamento usa tipografia, cromo e cores da Saints.
- Skills consultadas. Arquitetura, frontend, design system, segurança e testes da Saints. As instruções existentes cobrem os marcos iniciais.

## Inventário anterior

O FastAPI já tem autenticação própria, adaptador de streaming, paginação, histórico opcional, roteamento de transporte, cancelamento e limites de uso. O Next.js valida sessão e origem. O CRM já oferece edição e confirmação humanas. Há uma migração de projetos por conta. A instalação hospedada ainda depende da aplicação autorizada das migrations e de uma chave nova, com a credencial anterior revogada no provedor.

O histórico da IA, os índices do CRM e os projetos já têm migrations versionadas. Alterações futuras devem ser incrementais. Evite duplicar rotas ou recriar tabelas existentes. Use dados fictícios em testes. A chave compartilhada anteriormente fica fora dos testes.

## Plano de continuidade

1. Reaproveitar a base de conversas e confirmar as lacunas de consentimento, personalização e contexto.
2. Consolidar a interface e testar estados com e sem provedor configurado.
3. Implementar personalização, memória explícita e controles verificáveis.
4. Validar permissões, persistência, cotas, fluxo de ferramentas e limites dos módulos avançados.

Atualize este arquivo a cada marco, com os comandos executados, o último commit e as dependências pendentes.

## Estado no fim da implementação local

| Marco | Estado |
| --- | --- |
| 01 · Auditoria | Inventário local e leitura das migrations aplicadas no Supabase. |
| 02 · Fundação | Adaptador Gemini preservado. Contrato comum inclui contexto e configuração de geração. Inferência hospedada bloqueada pela falta de chave substituta. |
| 03 · Conversações | Interface compartilhada, busca por título, renomeação, favoritos, arquivo, restauração, modo temporário, avaliação e geração de outra resposta sem substituir a anterior. A disponibilidade efetiva dos recursos persistentes depende das migrations. |
| 04 e 05 · Personalidade e memória | Perfis versionados, preferências e memória explícita implementados com controles de conta, testes e flag desativada por padrão. |
| 06 · Contexto e consumo | Seleção textual limitada, esforço configurável, reserva SQL mensal por usuário e cotas locais. Resumos automáticos e orçamento compartilhado por tokens ainda pendentes. |
| 07 · Ferramentas | Controles do CRM e totais da agenda existentes reutilizados. A confirmação de gravação continua na interface autenticada. Registro de ferramentas invocáveis pelo modelo permanece pendente. |
| 08 · Conhecimento | A base de ajuda existente atende a prévia. Ingestão de documentos, referências, índices e validação de arquivos seguem pendentes. |
| 09 e 10 · Agentes e automações | Limites e dependências registrados. Jobs duráveis e execução externa dependem de ambiente aprovado. |
| 11 e 12 · Avaliação e entrega | Cenários automatizados de segurança, persistência simulada, integração e responsividade. Validação com provedor real e piloto físico pendentes. |

Para retomar, compare a branch com o último commit enviado, confira as migrations aplicadas segundo [homologação](../HOMOLOGACAO.md), use a [arquitetura](AI_ARCHITECTURE.md) e execute a [matriz de testes](AI_IMPLEMENTATION_REPORT.md). Os arquivos de ambiente são independentes por checkout.

Commits de implementação local. `e0fad74` cobre backend e migrations. `4a79f39` cobre interface e integração Next.js. Use `git rev-parse HEAD` para identificar o commit que inclui os relatórios.

## Ativação segura do Gemini

A revisão usa o SDK oficial com destino HTTPS fixo e bloqueio de redirecionamentos. O backend rejeita chaves administrativas na configuração do Supabase e suprime detalhes internos nas falhas de inicialização e de rota. O teste de transporte faz a requisição HTTP pelo SDK com credencial e respostas fictícias, inclusive em erros de autenticação, cota e tempo limite. O teste real exige uma chave nova no `backend/.env`, de um projeto Free confirmado no Google AI Studio. Veja o [procedimento da Saints IA](../SAINTS_AI.md#configuração-local-no-windows).

Em 3 de dezembro de 2026, o teste direto respondeu pelo adaptador real. A interface compilada também respondeu a uma pergunta fictícia sobre o Sistema Solar via Next.js e FastAPI, com Gemini real, Supabase Auth simulado e persistência remota desligada. A mesma rota retornou 401 antes do login. Esse resultado valida geração integrada, e o teste de navegador com uma conta Supabase real na prévia permanece como verificação independente.

## Etapa 10 · Reativação operacional da Saints IA em qualquer segmento

- **Escopo entregue:** a Saints IA foi reativada no menu lateral e via drawer global em 1 clique no cabeçalho (`AssistantQuickLauncher`) para workspaces de **Estética Automotiva** e **workspaces gerais** (`/app/assistant`), com a **Central operacional Saints IA** (`OperationalAssistantPanel`) integrada sem quebrar o chat existente (`GeminiChat`).
- **Capacidades operacionais:** ajuda contextual sobre o software por segmento, inspeção de dados reais isolada por organização, rascunho editável de WhatsApp (`wa.me`, sem envio automático), geração de fotos e vídeos (modo simulado claramente identificado, biblioteca de ativos por organização, cota de 30 dias 20 fotos / 5 vídeos e resposta limpa HTTP `503 media_provider_unconfigured` em modo estrito) e confirmação humana obrigatória em 2 etapas (Antes/Depois, validade de 15 min, uso único) com auditoria persistida em `organization_ai_tool_audits` e `organization_ai_media_assets`.
- **Segurança e RBAC:** isolamento multi-tenant validado no servidor e no banco (RLS agnóstica a segmento na migration `20261219193000_saints_ai_operations.sql`), bloqueio `403` para `member` (Recepção) em edições de preços/boxes/configurações do workspace tanto na proposta quanto na confirmação, bloqueio de escrita/mídia/WhatsApp para `viewer` e contexto opcional `workspace_context` adicionado de forma retrocompatível ao contrato do FastAPI (`backend/app/contracts.py`, `backend/app/chat.py`).
- **Verificação local (dados fictícios e PostgreSQL embarcado):** `pnpm.cmd typecheck` (0), `pnpm.cmd lint` (0), `pnpm.cmd build` (0), `pnpm.cmd test:unit` (51/51), `pnpm.cmd test:db` (20/20 incluindo `saints-ai-operations.test.mjs`), `pnpm.cmd test:auth saints-ai-operations.spec.ts studio-today.spec.ts agenda.spec.ts studio-quotes.spec.ts studio-access.spec.ts` (6/6 com 0 violações Axe e contraste WCAG >= 6.42:1), `pnpm.cmd test` (12/12 em 4 navegadores) e `git diff --check`. Veja o [relatório da Etapa 10](../stages/ESTETICA_10_SAINTS_IA_REPORT.md).
- **Dependências pendentes:** aplicação autorizada da migration `20261219193000_saints_ai_operations.sql` em ambiente hospedado, configuração de chave do provedor de mídia no servidor para sair do modo simulado e execução do `pytest` em máquina sem bloqueio de Controle de Aplicativo no `.venv`.
