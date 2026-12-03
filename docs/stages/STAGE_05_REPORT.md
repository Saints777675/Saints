# Etapa 05 · Intelligence Engine da Saints IA

**Estado:** implementação parcial com evidência local. Homologação hospedada e aceite integral pendentes.

## Entregas com evidência

- O chat autenticado compartilha a interface entre base de ajuda e geração Gemini. O gateway usa o FastAPI, com streaming local e consulta de progresso na prévia. [Operação da Saints IA](../SAINTS_AI.md) · [Gateway](../../src/server/modules/assistant/gemini-gateway.ts)
- O código inclui organização de conversas, modo temporário, preferências, memória explícita e reserva mensal por conta. Histórico no banco e recursos de personalização dependem das migrations e flags do ambiente. [Progresso e configuração](../ai/AI_PROGRESS.md) · [Migrations](../../supabase/migrations/)
- A interface oferece acesso aos controles de orçamento e proposta. A seleção do registro, a revisão e a confirmação da gravação passam pelo CRM autenticado. [Ações do workspace](../../src/features/assistant/WorkspaceActions.tsx) · [Arquitetura da IA](../ai/AI_ARCHITECTURE.md#segurança-e-módulos-avançados)

## Verificações anteriores

Em 3 de dezembro de 2026, o relatório técnico registrou lint, build, tipos, testes unitários, navegador, autenticação simulada, chat com provedor simulado, banco embarcado e testes do FastAPI. O registro posterior do mesmo dia inclui uma geração real pelo adaptador Gemini e outra pelo fluxo Next.js → FastAPI → Gemini, com Supabase Auth simulado e persistência remota desativada. A rota retornou 401 antes do login. [Matriz de testes](../ai/AI_IMPLEMENTATION_REPORT.md#testes) · [Evidência de geração real](../ai/AI_PROGRESS.md#ativação-segura-do-gemini)

## Pendências

- Confirmar as migrations aplicadas no ambiente autorizado e verificar o chat no navegador com conta Supabase real, persistência e personalização conforme a configuração. Validar isolamento entre contas, exclusão, modo temporário, reservas e limites efetivos.
- Validar qualidade e latência de respostas com cenários fictícios e registrar a versão, o provedor, o transporte e a configuração de persistência.
- Manter como pendentes os módulos avançados registrados no plano da IA, incluindo ingestão de documentos, ferramentas invocáveis pelo modelo, agentes, jobs duráveis e orçamento de tokens entre processos. [Arquitetura e limites](../ai/AI_ARCHITECTURE.md) · [Progresso por marco](../ai/AI_PROGRESS.md)
