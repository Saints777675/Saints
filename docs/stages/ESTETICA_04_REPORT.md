# Etapa 04 · Clientes e veículos

## Entrega

A rota **Clientes e veículos** reaproveita o cadastro de contatos do CRM e seu detalhe. **Novo cliente** grava o nome e o WhatsApp no contato existente do domínio comercial. No detalhe, **Vincular veículo** aceita marca, modelo, placa, cor, ano e observações. Marca, modelo e placa são obrigatórios. O último serviço e a próxima manutenção aparecem sem valores até que os respectivos fluxos sejam implementados.

A busca usa um único campo para nome, WhatsApp e placa. O telefone é comparado sem máscara e aceita as formas brasileira local e com DDI 55. A placa é guardada em maiúsculas, sem hífen, e aceita os formatos brasileiro anterior e Mercosul. A busca localiza o cliente vinculado e preserva a paginação e os filtros da listagem comercial.

## Arquivos e migration

| Área | Arquivos |
| --- | --- |
| Interface | `src/features/commercial/CommercialPage.tsx`, `CommercialWorkspace.tsx`, `Contacts.tsx`, `CustomerVehicles.tsx`, `src/styles/commercial.css` |
| Contratos e servidor | `src/features/commercial/customer-assets.ts`, `contracts.ts`, `src/server/modules/crm/commercial.ts`, `src/server/modules/organizations/access.ts`, `src/server/core/api.ts` |
| Banco | `supabase/migrations/20261218201000_customer_assets.sql` |
| Verificações | `supabase/tests/customer-assets.test.mjs`, `tests/auth/customer-assets.spec.ts`, fixture Supabase |

A migration cria `customer_assets`, com relação composta entre organização e contato e unicidade por organização, tipo e identificador. O primeiro tipo é `vehicle`. A RLS permite leitura para membros do estúdio e vínculo de veículo para Dono e Recepção em contatos ativos. A busca usa índices de palavras do nome, dígitos do telefone e placa. A migration foi aplicada em PostgreSQL embarcado de teste.

## Revisão visual e pendências

A captura `07_area_logada_clientes_veiculos_retorno.png` não foi encontrada nas pastas locais consultadas. A tela usa os componentes, tokens e tipografia do CRM Saints. A revisão Apple Design orientou a ordem dos campos, os rótulos, a mensagem de placa com exemplo e o foco no campo inválido. O cadastro de serviço, a manutenção e a homologação da migration no ambiente autorizado seguem pendentes.

## Verificação local

| Comando | Resultado |
| --- | --- |
| `pnpm typecheck`, `pnpm lint`, `pnpm build` | Passaram. |
| `pnpm test:unit`, `pnpm test:db` | 38 testes unitários e 14 testes de banco passaram. O novo cenário aplica as migrations versionadas, valida a busca, a placa repetida entre estúdios, a FK composta e o isolamento de leitura e escrita. |
| `pnpm test:auth customer-assets.spec.ts studio-access.spec.ts` | Os dois cenários passaram com Supabase simulado. Incluem cadastro de cliente com dois veículos, teclado e foco em erro de placa, busca com formatos diferentes, erro de duplicidade e isolamento entre os estúdios nas rotas comerciais. |
| `pnpm test:auth commercial.spec.ts commercial-context.spec.ts` | Os dois cenários do CRM geral passaram. |
| `pnpm test` | 64 cenários públicos passaram em Chrome, Edge, Firefox e WebKit. |

A inspeção renderizada verificou o formulário a 390 e 1440 px, sem overflow horizontal e sem violações detectadas pelo axe na seção de veículos. O botão para salvar manteve altura mínima de 44 px nas duas larguras. A prévia local abriu no detalhe de um cliente com dois veículos fictícios.
