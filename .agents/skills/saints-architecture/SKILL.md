---
name: saints-architecture
description: Definir limites de módulos, contratos, persistência e decisões de arquitetura da Saints.
---

# Arquitetura Saints

- Consulte [Arquitetura do backend](../../../docs/BACKEND_ARCHITECTURE.md) para identificar o módulo responsável e os ADRs existentes. Reutilize serviços entre a composição no servidor e os endpoints que tenham consumidor.
- Preserve os identificadores de organização nos serviços, os limites de paginação e a revisão que acompanha gravações concorrentes de CRM. Planeje mudanças de schema compatíveis com registros de versões anteriores.
- Registre uma decisão nova no documento de arquitetura quando ela alterar limites entre módulos, contratos ou o modelo de dados.
