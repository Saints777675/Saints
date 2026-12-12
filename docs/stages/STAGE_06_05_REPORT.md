Status: congelada na Fase 1 (hipótese, não compromisso)

# Etapa 06.5 · Conectividade e automações

**Estado:** pendente. A automação disponível no workspace é uma simulação com estado da sessão.

**Objetivo proposto.** Escolher fluxos e integrações que economizem trabalho manual e estabelecer execução rastreável, com autorização definida.

- **Base disponível.** Os fluxos de Automações usam gatilhos, ações e condições em simulação. A documentação da Saints IA descreve as condições para ativar agentes, integrações e jobs duráveis. [Simulação](../../src/features/operations/simulation.ts) · [Limites da IA](../ai/AI_ARCHITECTURE.md#segurança-e-módulos-avançados)
- **A definir.** Escolher a primeira integração e o tipo de evento com base no piloto. Definir escopo por organização, consentimento, registro, expiração e cancelamento antes de ativar efeitos externos.
- **Evidência de aceite proposta.** Cobrir simulação, disparo autorizado em ambiente de teste, evento repetido, falha recuperável, cancelamento e perda de permissão antes da execução. Conferir que o registro de execução preserva dados privados.
