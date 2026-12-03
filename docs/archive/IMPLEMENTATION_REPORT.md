# Relatório de implementação · Etapas 01–05

## Resultado e escopo

A branch `codex/saints-acesso-proposta` consolida o fluxo de orçamento, agenda e proposta e a preparação da Saints IA para dois aparelhos. A atualização inclui a correção do rascunho ao alternar pedidos, validação de CSP por etapa, execução dos testes de navegação com código compilado e cotas de 30 dias no processo FastAPI. A prévia HTTPS serve o frontend compilado a partir de `791f3f0`. As mudanças posteriores atingem backend, configuração de CI e documentação. O chat com provedor externo fica desativado na prévia.

A auditoria registrou seis achados com evidência. A lista discrimina as correções, o risco da credencial anterior e as dependências de homologação. Quatro skills existentes foram efetivamente utilizadas. As mudanças podem ser revisadas com `git diff --stat f046811..HEAD`. [Auditoria](AUDIT_REPORT.md) · [Skills](../SKILLS.md)

## Infraestrutura e operação

O checkout do PC pode ser atualizado por fast-forward. A execução local independente segue documentada para Windows e terminais separados. O acesso aos dois aparelhos, a disponibilidade após reinício e a restauração em homologação exigem validação própria. O fluxo de CI usa permissões de leitura e ações referenciadas por commit. [Sincronização](../DEVICE_SYNC.md) · [Execução local](../EXECUCAO_LOCAL.md)

## Banco, autenticação e segurança

O Supabase hospedado tem oito tabelas no schema público, todas com RLS habilitada. O cadastro por e-mail está habilitado com confirmação. Google e GitHub estão desativados no projeto consultado. Os simuladores validaram os callbacks PKCE e a renovação de sessão. A prévia confirmou HSTS no host, nonce de scripts em landing, login e workspace, redirecionamento para login e respostas 401 de APIs privadas. Os testes embarcados aplicaram as migrations e verificaram a separação de organizações e contas. A aplicação remota e a validação de backup dependem de ambiente e autorização específicos. [Homologação](../HOMOLOGACAO.md)

## Backend e Saints IA

O FastAPI usa o adaptador de provedor com streaming e consulta de progresso. Os testes exercitaram cancelamento, erros de provedor, privacidade, reservas de consumo, sessões, histórico e importação com confirmação. Os logs de geração registram estado, tempo e contagens de tokens quando o provedor as fornece. Os serviços do CRM executam ações autorizadas e oferecem um editor de proposta revisável. A memória disponível é o contexto recente da própria conversa com opt-in. Memórias permanentes editáveis, resumos, personalização de tom, telemetria persistente de custos e orçamento mensal compartilhado entre processos permanecem pendentes. [Arquitetura](../BACKEND_ARCHITECTURE.md) · [Saints IA](../SAINTS_AI.md)

## Verificações

| Categoria | Comando ou evidência | Resultado |
| --- | --- | --- |
| Frontend | `pnpm lint`, `pnpm build`, `pnpm typecheck` | APROVADO |
| Funções e contratos | `pnpm test:unit` | APROVADO · 14 testes |
| Navegação | `pnpm test` | APROVADO · 52 testes em Chromium, Edge, Firefox e WebKit |
| Acesso e CRM | `SAINTS_TEST_PRODUCTION=1 pnpm test:auth` | APROVADO · 11 cenários, incluindo troca de pedido, nova sessão e propostas |
| CSP em modo de observação | `SAINTS_CSP_REPORT_ONLY=1 SAINTS_TEST_PRODUCTION=1 pnpm test:auth --grep 'salva, abre'` | APROVADO · 1 jornada |
| IA | `SAINTS_TEST_PRODUCTION=1 pnpm test:gemini` com streaming e com consulta de progresso | APROVADO · 4 execuções com provedor simulado |
| Banco | `node --test --test-concurrency=1 supabase/tests/*.test.mjs` | APROVADO · 2 suítes |
| FastAPI | `uv run --locked python -m pytest -q` em `backend/` | APROVADO · 8 testes |
| Análise estática e dependências | Ruff, Bandit, Gitleaks, pip-audit e `pnpm audit --prod` | APROVADO nas verificações executadas |
| Prévia | `pnpm smoke:preview` e consulta anônima às APIs | APROVADO · 6 rotas, 2 respostas 401 e abertura no navegador |
| Auth e Gemini reais | Provedores sociais, confirmação e recuperação por e-mail, rotação e inferência | BLOQUEADO · configuração dos provedores, conta autorizada e credencial substituta |
| Uso em dois aparelhos e piloto | Sessões físicas, restauração de dados e observação de participantes | NÃO EXECUTADO |

A primeira execução da regressão da proposta expirou porque o seletor do teste buscava o nome no elemento errado. Foi corrigida para localizar o campo pelo papel acessível. A execução simultânea das duas suítes de PostgreSQL com outras compilações esgotou a memória em uma tentativa anterior. A reexecução sequencial passou. Os testes de interface usaram emulação em celular e tablet.
