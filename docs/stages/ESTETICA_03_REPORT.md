# Etapa 03 · Acesso ao estúdio

## Entrega

- Estética Automotiva é um segmento do workspace. A organização conserva o próprio plano. Dono e Recepção são os nomes usados pela interface para os vínculos existentes `owner` e `member`.
- O mesmo login abre o único estúdio da conta, mesmo quando a recepção ainda não tem um workspace pessoal. O menu segmentado usa Hoje, Agenda, Orçamentos, Clientes e veículos. Configurações exige vínculo de Dono no servidor. A agenda reaproveita os retornos e o cadastro de veículos fica para a etapa de ativos.
- O Dono vê **Equipe e permissões** na página Minha Empresa. O convite é enviado manualmente pelo Dono, tem prazo de sete dias e exige a conta Saints com e-mail confirmado correspondente. O link carrega o token no fragmento. O banco guarda seu hash, encerra a tentativa anterior quando o Dono gera novo link e consome o convite ao aceitar.
- **Acesso da equipe Saints** aparece para operadores autorizados. A ativação usa o UUID da organização existente. Consultar um estúdio para suporte exige motivo e devolve o nome, o identificador e o segmento após gravar ator, organização, horário e motivo.

## Migrations e decisões

`20261218195500_studio_access.sql` adiciona `organizations.segment`, tabelas privadas para operadores, convites e eventos, RPCs autorizadas e políticas restritivas sobre configurações do negócio e da Página Expressa no segmento. A ativação exige um Dono e preserva associações `owner` e `member`. Workspaces com associações incompatíveis exigem revisão antes da ativação.

Desativar a Recepção exclui o vínculo ativo e registra o evento na mesma transação. As relações existentes de atribuição usam `ON DELETE SET NULL`. O CRM e o Atendimento conservam os registros e liberam as atribuições à conta desativada. Um novo convite pode readmitir a pessoa. O Dono não pode desativar seu próprio vínculo pela interface de equipe.

Para homologar com um Supabase autorizado, aplique a migration nesse ambiente e cadastre o UUID autenticado do operador indicado pelo fundador em `saints_private.saints_operators` por uma sessão administrativa do banco. Essa autorização de operador é separada da associação a cada organização. O bootstrap usa o UUID da conta e não depende de nome de exibição ou metadados editáveis.

## Arquivos

| Área | Local |
| --- | --- |
| Acesso e sessão | `src/server/modules/organizations/access.ts`, `experience.ts`, `studio-access.ts`, fluxo de login e callback OAuth |
| Rotas | `src/app/api/v1/organizations`, página `/convite`, fronteiras de Configurações e erro 403 |
| Interface | `src/features/workspace/WorkspaceNav.tsx`, `Settings.tsx`, `StudioAccess.tsx`, `AcceptStudioInvitation.tsx`, catálogo e formulário de convite |
| Banco e testes | migration `studio_access`, `supabase/tests/studio-access.test.mjs`, `tests/auth/studio-access.spec.ts`, fixture Supabase |

## Limitações

A consulta de suporte tem escopo de metadados. Ela não concede acesso aos registros comerciais do estúdio. O envio do convite permanece manual. A captura `08_area_logada_configuracoes_dono.png` não foi encontrada nas pastas consultadas. O card segue a hierarquia, os componentes e os tokens do workspace Saints. A homologação remota e a autorização do operador real continuam pendentes.

## Verificação local

| Comando | Evidência |
| --- | --- |
| `pnpm typecheck`, `pnpm lint`, `pnpm build` | Compilação, tipos e lint passaram. O recurso `authInterrupts` da versão instalada do Next.js habilita a resposta 403 nas páginas privadas. |
| `pnpm test:unit` | 38 testes passaram. |
| `pnpm test:db` | 13 testes passaram. O cenário da etapa aplica todas as migrations versionadas em PGlite, usa dois estúdios e confirma os papéis, a proteção dos convites, os eventos, o isolamento do CRM e a revogação. |
| `pnpm test:auth studio-access.spec.ts` | O cenário passou com Supabase simulado. Inclui login direto, ativação, registro de suporte, convite, rotas de configurações com 403, tentativas de leitura e alteração cruzadas na API e bloqueio após a desativação. |
| `pnpm test:auth essential.spec.ts flows.spec.ts` | 18 cenários de regressão passaram, incluindo workspace geral, menus Essencial e Pro, login, PKCE, OAuth e CRM. |
| `pnpm test` | 64 testes públicos passaram em Chrome, Edge, Firefox e WebKit. |

O card foi verificado a 390 e 1440 px sem overflow horizontal, com área de toque de pelo menos 44 px no botão principal e sem violações detectadas pelo axe no card. A revisão Apple Design usou as diretrizes locais de acessibilidade, layout, botões e entrada de dados para conferir a hierarquia, rótulos e confirmação de desativação na interface web da Saints.

Os tokens Saints calculados sobre a superfície do card têm contraste de 17,19:1 para o texto principal e 7,48:1 para o texto secundário. A prévia local foi aberta em **Equipe e permissões** com um Dono e uma conta de Recepção fictícios.
