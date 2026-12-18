# Estado da Saints

## Versão e ambiente

- Repositório privado [Saints777675/Saints](https://github.com/Saints777675/Saints). A versão oficial é a `main`. Base desta revisão em 10 de dezembro de 2026: `cd2f322`.
- A Fase 1 roda localmente. Hospedagem e deploy estão fora do escopo.
- A versão oficial contém [15 migrations](supabase/migrations), de `20261128015738` a `20261205165000`. A conferência do ambiente isolado Saints — Homologação está documentada no [PR #2](https://github.com/Saints777675/Saints/pull/2), que ainda está em revisão.

## Recursos

- **Disponíveis no código:** cadastro e acesso com Supabase configurado, workspace, orçamentos, agenda de retornos e módulo comercial com leads, contatos, negociações, propostas, aprovação e PDF. O fluxo completo com contas de homologação está a confirmar.
- **Simulados na base oficial:** Automações, Atendimento e telas legadas de Vendas e Administração usam dados de exemplo. O módulo comercial de Vendas e a rota de documentos comerciais usam serviços do workspace. A separação das telas simuladas do menu autenticado está em revisão no [PR #3](https://github.com/Saints777675/Saints/pull/3).
- **Em preparação:** o catálogo de preços é ilustrativo. Cobrança e contratação pelo app ficam fora desta fase.

## Fase 1

- Objetivo: validar o percurso do orçamento ao cliente fechado para prestadores de serviços.
- Etapas 06.3 a 06.6 congeladas. Use um branch e um PR para cada item, diretamente a partir da `main`.
- Aplique migrations remotas somente com autorização específica e no projeto indicado. Mantenha credenciais fora do Git e dos arquivos compartilhados.
- Próxima validação funcional: cadastro, CRM, lead, proposta, PDF, aprovação e cliente. Verifique também o isolamento entre duas organizações com dados fictícios.
- O [Master Prompt V2.0](docs/MASTER_PROMPT_V2.md) reúne os requisitos de produto. O [adendo V2.1](docs/MASTER_PROMPT_V2_1.md) prevalece nas áreas que atualiza. A [V1.0 arquivada](docs/archive/MASTER_PROMPT.md) serve como referência histórica e complementar.
