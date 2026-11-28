# SAINTS — MASTER PROMPT V2.1

## Robust Backend, Modular Architecture, Independent Navigation & Enterprise-Ready Foundation

### ADENDO OFICIAL AO MASTER PROMPT V2.0

Este documento complementa integralmente o Master Prompt v2.0 da Saints.

Preserve todas as instruções, requisitos, skills, conectores, referências visuais, funcionalidades, padrões de qualidade e estratégias anteriormente estabelecidos.

Em caso de conflito relacionado ao backend, arquitetura, segurança, persistência ou organização das páginas, priorize as instruções deste adendo.

Não reinicie o projeto.

Não descarte implementações existentes que estejam corretas.

Não antecipe funcionalidades de fases futuras.

---

# 67. ENGENHARIA DE BACKEND

Atue como um engenheiro de backend sênior, arquiteto de software e especialista em sistemas SaaS escaláveis.

Construa uma fundação de backend profissional, segura, modular, testável, observável e preparada para crescimento.

Não desenvolva apenas uma interface visual conectada diretamente ao banco de dados sem regras de negócio adequadas.

A Saints deverá possuir uma separação clara entre frontend, regras de negócio, persistência, autenticação, autorização e integrações.

Priorize:

- Segurança.
- Integridade dos dados.
- Escalabilidade.
- Confiabilidade.
- Performance.
- Manutenibilidade.
- Testabilidade.
- Observabilidade.
- Baixo acoplamento.
- Alta coesão.
- Simplicidade operacional.
- Eficiência de recursos.

A arquitetura deverá permitir a evolução de funcionalidades demonstrativas para funcionalidades operacionais sem exigir a reconstrução completa da aplicação.

---

# 68. SKILLS DE BACKEND E ARQUITETURA

Utilize obrigatoriamente, quando disponíveis:

- [$backend-patterns](C:\Users\luc4s\.codex\skills\backend-patterns\SKILL.md)
- [$design-system](C:\Users\luc4s\.codex\skills\design-system\SKILL.md)
- [$frontend-design-direction](C:\Users\luc4s\.codex\skills\frontend-design-direction\SKILL.md)
- [$frontend-slides](C:\Users\luc4s\.codex\skills\frontend-slides\SKILL.md)
- @skill-creator
- Figma
- Supabase
- Template Creator

Utilize também skills relacionadas a:

- Backend Architecture.
- API Design.
- Database Design.
- PostgreSQL.
- Supabase.
- Authentication.
- Authorization.
- Application Security.
- Multi-Tenancy.
- Software Testing.
- Observability.
- Performance Optimization.
- Code Review.
- DevOps.

Descubra quais skills realmente existem no ambiente.

Utilize @skill-creator para criar, quando necessário:

- saints-backend
- saints-api
- saints-database
- saints-auth
- saints-security
- saints-multi-tenancy
- saints-testing
- saints-observability
- saints-integrations
- saints-ai

Cada skill deverá possuir responsabilidades específicas e instruções reutilizáveis.

Evite carregar todas as skills simultaneamente.

Não invente ferramentas ou skills inexistentes.

---

# 69. ARQUITETURA MODULAR DE BACKEND

Adote inicialmente um monólito modular.

Não utilize microsserviços prematuramente.

Utilize princípios de Clean Architecture, Domain-Driven Design e arquitetura hexagonal de forma pragmática, somente quando agregarem valor.

Organize o backend em camadas.

## Presentation Layer

Responsável por:

- Route Handlers.
- Controllers, quando necessários.
- Server Actions.
- Recebimento de requisições.
- Validação inicial.
- Respostas HTTP.
- Tratamento de erros.

## Application Layer

Responsável por:

- Casos de uso.
- Serviços de aplicação.
- Coordenação de operações.
- Autorização contextual.
- Transações.
- Comunicação entre módulos.

## Domain Layer

Responsável por:

- Entidades.
- Regras de negócio.
- Value Objects, quando necessários.
- Políticas de domínio.
- Validações de negócio.
- Contratos internos.

## Infrastructure Layer

Responsável por:

- Supabase.
- PostgreSQL.
- Repositórios.
- Persistência.
- Provedores externos.
- Cache, quando necessário.
- Logs.
- Serviços de infraestrutura.

Não criar abstrações, interfaces ou classes desnecessárias para operações simples.

Manter as regras de negócio independentes da interface visual.

---

# 70. STACK DE BACKEND

Utilize preferencialmente:

- TypeScript com strict mode.
- Next.js App Router.
- Route Handlers.
- Server Actions.
- Supabase.
- PostgreSQL.
- Supabase Auth.
- Supabase SSR.
- Zod.
- Vitest.
- Playwright.

Avaliar futuramente, somente quando necessário:

- Node.js em serviços dedicados.
- Fastify.
- NestJS.
- Redis.
- Filas de processamento.
- Workers.
- Webhooks.
- Supabase Edge Functions.
- Cloudflare Workers.
- Cloudflare Queues.
- Cloudflare R2.
- OpenTelemetry.

Não instalar todas essas tecnologias na primeira fase.

Verificar compatibilidade entre dependências e ambientes de execução.

Preservar a stack existente quando tecnicamente adequada.

---

# 71. ESTRUTURA MODULAR DO BACKEND

Utilize como referência conceitual:

```text
src/
  app/
    api/
      v1/
    (marketing)/
    (auth)/
    (workspace)/

  server/
    core/
      auth/
      authorization/
      database/
      security/
      errors/
      logging/
      validation/
      config/

    modules/
      accounts/
      organizations/
      workspaces/
      crm/
      assistant/
      automations/
      support/
      sales/
      administration/
      billing/
      feedback/
      preferences/

    infrastructure/
      supabase/
      repositories/
      providers/

  features/
    auth/
    dashboard/
    crm/
    assistant/
    automations/
    support/
    sales/
    administration/
    billing/
    settings/
    feedback/
    help/

  components/
    ui/
    layout/
    shared/
    marketing/
    dashboard/

  config/
  hooks/
  styles/
  types/
  lib/

supabase/
  migrations/
  tests/
  seed.sql

tests/
  unit/
  integration/
  e2e/
  security/

docs/
  architecture/
  api/
  database/
  security/
  adr/
```

Adapte a estrutura ao repositório existente.

Crie somente diretórios e arquivos necessários à fase atual.

Proteja módulos exclusivos do servidor contra importações acidentais pelo frontend.

---

# 72. DESIGN DE APIs

Desenvolva APIs internas consistentes, documentadas e seguras.

Utilize REST quando apropriado.

Adote versionamento para contratos HTTP que precisem evoluir independentemente dos consumidores.

Exemplo de rotas conceituais:

```text
/api/v1/profile
/api/v1/organizations
/api/v1/workspaces
/api/v1/crm
/api/v1/crm/contacts
/api/v1/crm/deals
/api/v1/crm/templates
/api/v1/crm/generate
/api/v1/assistant/chat
/api/v1/automations
/api/v1/automations/simulate
/api/v1/support
/api/v1/sales
/api/v1/administration
/api/v1/plans
/api/v1/preferences
/api/v1/feedback
/api/health
```

Não criar endpoints desnecessários quando Server Actions ou serviços internos forem suficientes.

Não duplicar mecanismos para a mesma operação.

Cada endpoint implementado deverá possuir:

- Validação de entrada.
- Autenticação, quando necessária.
- Autorização.
- Verificação de organização.
- Regras de negócio.
- Tratamento de erros.
- Resposta consistente.
- Rate limiting, quando pertinente.
- Testes.

Utilizar códigos HTTP adequados.

Não retornar stack traces, informações internas ou segredos ao cliente.

Documentar APIs relevantes em OpenAPI quando houver benefício.

---

# 73. AUTENTICAÇÃO E GESTÃO DE SESSÕES

Utilize Supabase Auth como provedor principal.

Não implementar um sistema próprio de armazenamento de senhas.

Suportar:

- Cadastro Pessoa Física.
- Cadastro Pessoa Jurídica.
- Login.
- Logout.
- Verificação de e-mail.
- Recuperação de senha.
- Redefinição de senha.
- Renovação de sessão.
- Sessão expirada.
- Proteção de rotas.
- Proteção contra abuso.

Utilizar cookies e mecanismos de sessão compatíveis com as recomendações atuais do Supabase SSR.

Validar a identidade no servidor antes de operações protegidas.

Não confiar exclusivamente em estados de autenticação do frontend.

Não utilizar localStorage como fonte de autoridade para sessões.

Preparar futura implementação de:

- MFA.
- Login social.
- Gerenciamento de dispositivos.
- SSO empresarial.

Não implementar esses recursos avançados sem necessidade ou aprovação.

---

# 74. ARQUITETURA MULTI-TENANT

A Saints deverá ser preparada para atender múltiplas organizações independentes.

Cada usuário poderá possuir um workspace pessoal ou empresarial.

A arquitetura deverá permitir futuramente múltiplos membros e organizações.

## Requisitos

- Isolamento de dados por organização.
- Verificação de associação.
- Controle de permissões.
- Row Level Security.
- Chaves estrangeiras.
- Restrições de integridade.
- Validação no servidor.
- Testes de acesso cruzado.

Não confiar em identificadores de organização fornecidos pelo cliente sem validação.

Impedir que um usuário:

- Acesse dados de outra organização.
- Modifique registros de outra empresa.
- Altere seu próprio nível de acesso indevidamente.
- Acesse funcionalidades restritas.
- Manipule limites de assinatura.
- Consulte informações privadas de outros usuários.

Implementar políticas RLS para todas as tabelas privadas pertinentes.

Testar isolamento em consultas, inserções, atualizações e exclusões.

---

# 75. CONTROLE DE ACESSO E PERMISSÕES

Adotar RBAC básico.

Preparar os seguintes papéis:

## Owner

Proprietário da organização.

## Admin

Administrador autorizado.

## Member

Membro com permissões operacionais.

## Viewer

Usuário com acesso de leitura.

Implementar somente os papéis necessários nesta fase.

Preparar permissões específicas para:

- Visualizar CRM.
- Criar CRM.
- Editar CRM.
- Excluir registros.
- Gerenciar contatos.
- Gerenciar automações.
- Visualizar atendimento.
- Gerenciar vendas.
- Gerenciar configurações.
- Gerenciar membros.
- Consultar planos.

Aplicar autorização no servidor e no banco.

Ocultar um botão no frontend não constitui controle de acesso.

Não utilizar metadados editáveis pelo usuário como fonte de privilégios.

---

# 76. BANCO DE DADOS ROBUSTO

Utilize Supabase PostgreSQL.

Priorize modelagem relacional adequada e integridade referencial.

Implementar:

- Primary keys.
- Foreign keys.
- Unique constraints.
- Check constraints.
- Índices.
- Transações.
- Timestamps.
- Migrations versionadas.
- RLS.
- Políticas de acesso.
- Validação de dados.
- Controle de concorrência quando necessário.

Utilizar UUIDs quando apropriado.

Armazenar timestamps de forma consistente.

Utilizar tipos monetários exatos para futuros valores financeiros.

Evitar floating point para dinheiro.

Utilizar JSONB somente quando a flexibilidade for justificada, como configurações de CRM.

Não armazenar todo o domínio em estruturas JSON genéricas.

Evitar consultas N+1.

Implementar paginação e filtros nas consultas que possam crescer.

Não utilizar SELECT indiscriminado de todas as colunas quando desnecessário.

---

# 77. MODELAGEM DE DADOS

Utilize como referência inicial:

## Core

- profiles
- organizations
- organization_members
- user_preferences
- user_consents

## CRM

- crm_workspaces
- crm_templates
- crm_fields
- crm_contacts
- crm_companies
- crm_pipelines
- crm_stages
- crm_deals
- crm_notes
- crm_tasks

## Automações

- automation_templates
- demo_automations
- demo_automation_runs

## Inteligência artificial

- assistant_conversations
- assistant_messages
- ai_usage_records

## Produto

- plans
- feature_entitlements
- feedback

## Segurança

- audit_logs

Esta lista representa uma modelagem conceitual, não uma autorização para criar todas as tabelas.

Implemente somente as tabelas necessárias às funcionalidades aprovadas.

Mantenha dados demonstrativos isolados de dados reais.

Não armazenar conversas de IA desnecessariamente.

Definir retenção e exclusão de dados conforme finalidade.

Não aplicar migrations remotas sem autorização.

---

# 78. INTEGRIDADE, TRANSAÇÕES E CONCORRÊNCIA

Utilize transações para operações que precisam ser atômicas.

Exemplos:

- Criação de organização e associação inicial.
- Criação de CRM com suas etapas.
- Atualizações que afetam múltiplos registros.
- Alterações futuras de permissões.
- Operações financeiras futuras.

Evitar estados inconsistentes.

Implementar idempotência quando houver risco de execução duplicada.

Preparar mecanismos para evitar:

- Registros duplicados.
- Requisições repetidas.
- Condições de corrida.
- Atualizações conflitantes.
- Execuções duplicadas de automações.
- Inconsistências entre módulos.

Não introduzir sistemas distribuídos complexos para resolver problemas que ainda não existem.

---

# 79. BACKEND DO CRM INTELIGENTE

O CRM deverá possuir um módulo independente.

Responsabilidades:

- Gerenciamento de configurações.
- Templates.
- Contatos.
- Empresas.
- Oportunidades.
- Funis.
- Etapas.
- Notas.
- Tarefas.
- Campos personalizados.

A geração de CRM deverá utilizar configurações estruturadas.

Fluxo:

1. Receber descrição do usuário.
2. Identificar segmento e objetivo.
3. Selecionar template ou gerar configuração estruturada.
4. Validar a configuração.
5. Verificar limites e permissões.
6. Apresentar prévia.
7. Solicitar confirmação.
8. Criar CRM demonstrativo.
9. Registrar resultado.

A IA não poderá gerar ou executar SQL arbitrário.

Não criar uma tabela física para cada CRM personalizado.

Utilizar um modelo compartilhado, flexível e validado.

A geração inicial deverá funcionar com templates e regras determinísticas, mesmo sem uma API de IA.

---

# 80. BACKEND DA SAINTS AI

Criar uma camada de serviços de IA independente da interface.

Responsabilidades:

- Receber mensagens.
- Validar entradas.
- Identificar contexto.
- Consultar base de conhecimento.
- Gerar respostas.
- Controlar consumo.
- Tratar erros.
- Aplicar limites.
- Proteger dados.

Preparar adaptadores para futuros provedores:

- OpenAI.
- Anthropic.
- Outros provedores autorizados.

Não implementar todos os provedores nesta fase.

A assistente deverá inicialmente responder dúvidas sobre a plataforma.

Utilizar uma base de conhecimento local e respostas demonstrativas transparentes.

Quando houver integração real autorizada:

- Executar chamadas no servidor.
- Limitar tamanho das entradas.
- Limitar tokens de saída.
- Controlar requisições.
- Aplicar timeouts.
- Tratar indisponibilidade.
- Validar saídas estruturadas.
- Minimizar dados enviados ao provedor.
- Proteger contra prompt injection.
- Controlar custos por usuário e organização.

Não conceder acesso irrestrito ao banco de dados.

Não permitir execução autônoma de ferramentas.

Não expor chaves de API.

---

# 81. BACKEND DE AUTOMAÇÕES

Criar um módulo demonstrativo independente.

Estrutura conceitual:

- Trigger.
- Condition.
- Action.
- Execution.
- Execution Result.

Cada automação deverá possuir:

- Identificador.
- Nome.
- Descrição.
- Organização.
- Gatilho.
- Condições.
- Ações.
- Configuração.
- Status.
- Histórico.

Nesta fase, executar somente simulações locais e controladas.

Não executar código fornecido pelo usuário.

Não enviar e-mails ou mensagens reais.

Não integrar sistemas externos sem autorização.

Preparar evolução futura para:

- Filas.
- Workers.
- Agendamentos.
- Webhooks.
- Retries.
- Idempotência.
- Dead-letter queues.
- Cancelamento.
- Limites de execução.
- Aprovação humana.

Não instalar infraestrutura de processamento distribuído nesta fase.

---

# 82. BACKEND DE ATENDIMENTO, VENDAS E ADMINISTRAÇÃO

Criar módulos independentes com responsabilidades claras.

## Atendimento

- Conversas demonstrativas.
- Classificação.
- Status.
- Prioridade.
- Respostas sugeridas.
- Histórico.
- Transferência simulada.

## Vendas

- Leads.
- Oportunidades.
- Funil.
- Atividades.
- Propostas demonstrativas.
- Acompanhamentos.

Reutilizar as regras de negócio e dados do CRM.

Não duplicar contatos e oportunidades desnecessariamente.

## Administração

- Tarefas.
- Solicitações.
- Lembretes.
- Checklists.
- Processos.
- Aprovações simuladas.

Utilizar dados fictícios e serviços demonstrativos isolados.

Preparar contratos internos para futuras implementações operacionais.

---

# 83. BACKEND DE PLANOS E ASSINATURAS

Criar um módulo de planos independente.

Planos obrigatórios:

- Free.
- Plus.
- Pro.
- Ultra.
- Enterprise.

Centralizar:

- Identificadores.
- Nomes.
- Preços demonstrativos.
- Recursos.
- Limites.
- Benefícios.
- Entitlements.
- Status de disponibilidade.

Separar:

- Plano apresentado comercialmente.
- Assinatura efetivamente contratada.
- Permissões concedidas.
- Consumo de recursos.

Nesta fase, não implementar pagamentos reais.

Não conceder privilégios reais com base em uma alteração de plano demonstrativa.

Preparar futura integração com Stripe ou Asaas.

Quando houver cobrança real, implementar:

- Webhooks autenticados.
- Idempotência.
- Controle de assinaturas.
- Cancelamentos.
- Reconciliação.
- Histórico.
- Limites validados no servidor.

---

# 84. SEGURANÇA AVANÇADA

Adotar recomendações pertinentes do OWASP Top 10 e OWASP API Security Top 10.

Implementar controles proporcionais ao escopo.

## Proteção de aplicação

- Validação de entradas.
- Validação de saídas.
- Sanitização quando necessária.
- Prevenção de XSS.
- Prevenção de SQL Injection.
- Proteção contra CSRF quando aplicável.
- Prevenção de IDOR e BOLA.
- Proteção contra escalada de privilégios.
- Proteção contra mass assignment.
- Rate limiting.
- Limites de payload.
- Controle de CORS.
- Security headers.
- Content Security Policy.

## Proteção de infraestrutura

- Variáveis de ambiente.
- Segredos exclusivos do servidor.
- Separação de ambientes.
- Menor privilégio.
- HTTPS em produção.
- Verificação de dependências.
- Secret scanning.
- Logs seguros.

## Proteção de dados

- RLS.
- Isolamento multi-tenant.
- Minimização de dados.
- Retenção definida.
- Exclusão controlada.
- Backups.
- Estratégia de restauração.

Não criar mecanismos criptográficos próprios.

Não armazenar informações sensíveis sem necessidade.

Não declarar a plataforma invulnerável.

---

# 85. TRATAMENTO CENTRALIZADO DE ERROS

Criar um padrão consistente de erros.

Diferenciar:

- Erros de validação.
- Erros de autenticação.
- Erros de autorização.
- Recursos inexistentes.
- Conflitos.
- Limites excedidos.
- Erros de integração.
- Indisponibilidade.
- Erros internos.

Retornar mensagens claras ao usuário.

Registrar detalhes técnicos somente em ambientes e logs apropriados.

Utilizar identificadores de requisição quando necessário.

Não expor:

- Stack traces.
- Consultas SQL.
- Credenciais.
- Tokens.
- Estruturas internas.
- Dados de outras organizações.

Criar estados de erro e recuperação no frontend.

---

# 86. OBSERVABILIDADE E AUDITORIA

Preparar observabilidade desde o início, sem infraestrutura excessiva.

Implementar quando pertinente:

- Logs estruturados.
- Níveis de severidade.
- Identificadores de requisição.
- Registro de falhas.
- Métricas de latência.
- Monitoramento de erros.
- Health checks.
- Eventos de segurança.

Preparar futura integração com:

- Sentry.
- OpenTelemetry.
- PostHog, respeitando privacidade e consentimento.

Registrar eventos relevantes de auditoria:

- Alterações de permissões.
- Alterações de configurações.
- Criação e exclusão de recursos.
- Falhas de autorização.
- Operações administrativas sensíveis.

Não registrar senhas, tokens, segredos ou conteúdos privados desnecessários.

Não inventar métricas de disponibilidade.

---

# 87. PERFORMANCE E ESCALABILIDADE DO BACKEND

Priorizar eficiência desde a primeira implementação.

Aplicar:

- Consultas eficientes.
- Índices adequados.
- Paginação.
- Seleção de colunas.
- Redução de requisições duplicadas.
- Limites de payload.
- Processamento assíncrono quando justificado.
- Timeouts.
- Cache seguro.
- Controle de conexões.
- Redução de chamadas externas.
- Lazy loading de módulos quando apropriado.

Não armazenar respostas privadas em caches compartilhados sem isolamento adequado.

Não adicionar Redis, filas ou microsserviços sem necessidade demonstrada.

Medir gargalos antes de otimizar.

Preparar evolução futura para milhares de organizações, sem afirmar capacidade de escala que não tenha sido testada.

---

# 88. BACKUPS E RECUPERAÇÃO

Definir estratégia inicial de recuperação.

Documentar:

- Recursos persistidos.
- Política de backups.
- Frequência disponível.
- Procedimento de restauração.
- Responsabilidades.
- Dependências.
- Limitações do plano Supabase.
- Estratégia de recuperação de incidentes.

Verificar os recursos efetivamente disponíveis no ambiente contratado.

Utilizar migrations reversíveis quando tecnicamente possível.

Planejar mudanças de schema compatíveis.

Não executar exclusões em massa ou restaurações sem autorização.

Não considerar um backup confiável sem validar sua capacidade de restauração.

---

# 89. NAVEGAÇÃO MODULAR E ABAS INDEPENDENTES

Cada funcionalidade principal da Saints deverá possuir uma rota independente.

Não concentrar todos os recursos em uma única página.

Não utilizar uma landing page como substituto do aplicativo.

Não utilizar abas meramente decorativas.

Criar uma estrutura de navegação profissional, intuitiva e escalável.

## Navegação pública

```text
/
 /platform
 /solutions
 /features
 /how-it-works
 /pricing
 /demo
 /help
 /login
 /register
 /forgot-password
 /reset-password
 /verify-email
 /terms
 /privacy
 /cookies
 /refund-policy
 /acceptable-use
 /security
```

## Navegação privada

```text
/app
/app/assistant
/app/crm
/app/automations
/app/support
/app/sales
/app/administration
/app/plans
/app/settings
/app/feedback
/app/help
```

Utilizar layouts compartilhados para áreas públicas, autenticação e workspace.

Proteger todas as rotas privadas pertinentes.

Manter URLs previsíveis.

Permitir navegação direta, atualização da página e histórico do navegador.

---

# 90. SUBPÁGINAS DE CADA FUNCIONALIDADE

## Visão Geral

```text
/app
```

Apresentar indicadores, atividades, primeiros passos e ações rápidas.

## Saints AI

```text
/app/assistant
/app/assistant/history
```

Chat, dúvidas, perguntas sugeridas e histórico quando disponível.

## Meu CRM

```text
/app/crm
/app/crm/new
/app/crm/templates
/app/crm/[crmId]
/app/crm/[crmId]/contacts
/app/crm/[crmId]/companies
/app/crm/[crmId]/pipeline
/app/crm/[crmId]/tasks
/app/crm/[crmId]/settings
```

## Automações

```text
/app/automations
/app/automations/new
/app/automations/templates
/app/automations/history
/app/automations/[automationId]
```

## Atendimento

```text
/app/support
/app/support/inbox
/app/support/conversations
/app/support/analytics
```

## Vendas

```text
/app/sales
/app/sales/leads
/app/sales/opportunities
/app/sales/proposals
/app/sales/activities
```

## Administração

```text
/app/administration
/app/administration/tasks
/app/administration/documents
/app/administration/requests
/app/administration/processes
```

## Planos

```text
/app/plans
/app/plans/compare
```

## Configurações

```text
/app/settings
/app/settings/profile
/app/settings/workspace
/app/settings/security
/app/settings/privacy
/app/settings/appearance
```

## Feedback

```text
/app/feedback
```

## Ajuda

```text
/app/help
```

Esta estrutura representa o mapa de navegação pretendido.

Criar rotas somente quando houver conteúdo útil e funcionalidade correspondente.

Não criar páginas vazias apenas para preencher a arquitetura.

Subseções simples poderão utilizar tabs internas acessíveis em vez de rotas adicionais.

---

# 91. SIDEBAR E EXPERIÊNCIA DE NAVEGAÇÃO

Criar uma sidebar premium inspirada em Linear, Attio e Raycast.

## Grupo Plataforma

- Visão Geral.
- Saints AI.
- Meu CRM.
- Automações.

## Grupo Operações

- Atendimento.
- Vendas.
- Administração.

## Grupo Workspace

- Planos.
- Configurações.

## Grupo Suporte

- Feedback.
- Ajuda.

Implementar:

- Ícones Lucide.
- Indicador de página ativa.
- Submenus expansíveis.
- Sidebar recolhível.
- Tooltips.
- Breadcrumbs.
- Navegação por teclado.
- Menu de perfil.
- Seletor de workspace quando funcional.
- Transições discretas.

No mobile, utilizar drawer acessível ou navegação compacta adequada.

Não permitir que a sidebar comprometa o espaço útil das páginas.

Manter a identidade monocromática:

- Preto.
- Branco.
- Cinza.
- Grafite.
- Prata.

Utilizar cores semânticas discretas para estados importantes.

---

# 92. PADRÃO VISUAL DAS PÁGINAS INTERNAS

Cada página deverá possuir:

- Título.
- Descrição curta.
- Ação principal.
- Navegação contextual.
- Conteúdo organizado.
- Estados de carregamento.
- Estados vazios.
- Estados de erro.
- Feedback de sucesso.
- Responsividade.
- Acessibilidade.

Cada módulo deverá ter uma composição adequada à sua função.

Não reutilizar indiscriminadamente o mesmo layout de cards.

## CRM

Priorizar tabelas, Kanban, filtros e organização de dados.

## Saints AI

Priorizar interface conversacional minimalista.

## Automações

Priorizar representação visual de gatilhos e ações.

## Atendimento

Priorizar caixa de entrada e visualização de conversas.

## Vendas

Priorizar funis, oportunidades e atividades.

## Administração

Priorizar tarefas, checklists e organização de processos.

## Planos

Priorizar clareza comercial e comparação de recursos.

## Configurações

Priorizar formulários claros e organização por categorias.

Utilizar o mesmo Design System em toda a plataforma.

---

# 93. INTEGRAÇÃO FRONTEND E BACKEND

Não desenvolver frontend e backend como sistemas desconectados.

Definir contratos consistentes.

Utilizar:

- Schemas compartilhados quando apropriado.
- Tipos TypeScript.
- Validação no servidor.
- Serviços de aplicação.
- DTOs quando necessários.
- Respostas previsíveis.
- Estados de carregamento.
- Tratamento de erros.
- Atualização de dados.
- Controle de concorrência.

Separar provedores demonstrativos de provedores operacionais.

Exemplo conceitual:

```text
CRM Interface
    |
CRM Application Service
    |
Validated CRM Contract
    |
Demo Provider ou Database Repository
```

A escolha do provedor deverá respeitar o ambiente, as permissões e o modo de operação.

Não permitir que o usuário altere o modo demonstrativo para operacional manipulando o frontend.

---

# 94. TESTES AVANÇADOS DE BACKEND

Implementar testes proporcionais às funcionalidades desenvolvidas.

## Testes unitários

- Regras de negócio.
- Validação.
- Permissões.
- Limites.
- Gerador de CRM.
- Simulação de automações.

## Testes de integração

- Autenticação.
- Persistência.
- APIs.
- Transações.
- Repositórios.
- RLS.
- Organizações.

## Testes de segurança

- Acesso não autorizado.
- Manipulação de identificadores.
- Acesso cruzado entre organizações.
- Escalada de privilégios.
- Manipulação de planos.
- Exposição de segredos.
- Entradas inválidas.
- Abuso de endpoints.
- Ações externas indevidas em modo demo.

## Testes de navegação

- Acesso direto a cada rota.
- Proteção de rotas privadas.
- Atualização de página.
- Histórico do navegador.
- Sidebar.
- Submenus.
- Navegação mobile.
- Estados vazios.
- Página 404.

## Testes de performance

Executar testes básicos de latência e carga em ambientes autorizados quando houver serviços operacionais.

Não executar testes agressivos contra produção.

Não declarar aprovação sem evidências.

---

# 95. DOCUMENTAÇÃO TÉCNICA ADICIONAL

Criar ou atualizar:

```text
docs/BACKEND_ARCHITECTURE.md
docs/API_DESIGN.md
docs/DATABASE_SCHEMA.md
docs/AUTHENTICATION.md
docs/AUTHORIZATION.md
docs/MULTI_TENANCY.md
docs/NAVIGATION_MAP.md
docs/ERROR_HANDLING.md
docs/OBSERVABILITY.md
docs/BACKUP_RECOVERY.md
docs/SECURITY_TESTING.md
docs/SCALABILITY_STRATEGY.md
```

Evitar duplicar informações já presentes em outros documentos.

Consolidar arquivos quando for mais eficiente.

Registrar decisões arquiteturais importantes em ADRs.

Atualizar AGENTS.md e CLAUDE.md com as novas regras.

---

# 96. ORDEM DE IMPLEMENTAÇÃO ATUALIZADA

## Etapa 0 — Auditoria

- Inspecionar projeto.
- Verificar skills.
- Verificar conectores.
- Identificar riscos.
- Definir arquitetura.
- Definir mapa de navegação.

## Etapa 1 — Design Foundation

- Figma.
- Identidade.
- Design System.
- Componentes.
- Protótipos.
- Sidebar.
- Layouts.

## Etapa 2 — Landing Page

- Hero.
- Elementos 3D.
- Navegação pública.
- Conteúdo.
- Responsividade.

## Etapa 3 — Backend Foundation

- Estrutura modular.
- Configurações.
- Validação.
- Tratamento de erros.
- Conexão autorizada com Supabase.
- Migrations locais.
- Segurança inicial.

## Etapa 4 — Authentication & Core

- Cadastro PF/PJ.
- Login.
- Sessões.
- Organizações.
- Workspaces.
- RLS.
- Onboarding.

## Etapa 5 — Dashboard & Navigation

- Sidebar.
- Rotas independentes.
- Layout privado.
- Configurações.
- Estados de interface.

## Etapa 6 — CRM

- Templates.
- Gerador.
- Configurações estruturadas.
- Backend demonstrativo.
- Contatos.
- Funil.

## Etapa 7 — Saints AI

- Assistente.
- Base de conhecimento.
- Serviços de IA.
- Limites.
- Segurança.

## Etapa 8 — Automation & Business

- Automações.
- Atendimento.
- Vendas.
- Administração.
- Simulações.

## Etapa 9 — Plans & Legal

- Planos.
- Políticas.
- Cookies.
- SEO.
- Robots.txt.
- Sitemap.xml.
- Llms.txt.
- Llms-full.txt.

## Etapa 10 — Quality Assurance

- Testes.
- Segurança.
- Revisão de código.
- Revisão visual.
- Performance.
- Acessibilidade.
- Documentação.

Aguardar aprovação entre entregas.

Não implementar todas as etapas simultaneamente.

---

# 97. CRITÉRIOS ADICIONAIS DE ACEITAÇÃO

A fundação deverá possuir:

- Backend modular.
- Regras de negócio organizadas.
- Autenticação segura.
- Autorização validada no servidor.
- Isolamento multi-tenant.
- RLS testada quando houver persistência.
- Migrations versionadas.
- APIs consistentes quando necessárias.
- Tratamento centralizado de erros.
- Validação de entradas.
- Logs seguros.
- Testes de backend.
- Rotas independentes.
- Sidebar funcional.
- Submenus pertinentes.
- Navegação mobile.
- Integração consistente entre frontend e backend.
- Dados demonstrativos isolados.
- Documentação atualizada.
- Ausência de segredos expostos.
- Ausência de falhas críticas conhecidas.

Não declarar conclusão quando requisitos críticos não estiverem atendidos.

---

# 98. ECONOMIA DE TOKENS E RECURSOS

Preservar integralmente o protocolo de eficiência do Master Prompt v2.0.

Adicionalmente:

- Não criar código para funcionalidades futuras.
- Não criar APIs sem consumidores.
- Não criar tabelas sem necessidade.
- Não duplicar serviços.
- Não duplicar validações desnecessariamente.
- Não criar abstrações excessivas.
- Não instalar infraestrutura prematuramente.
- Não repetir documentação.
- Carregar somente as skills pertinentes.
- Utilizar buscas direcionadas no repositório.
- Executar testes específicos durante desenvolvimento.
- Executar verificações completas nos marcos de entrega.
- Utilizar modelos mais capazes para decisões críticas.
- Utilizar modelos econômicos para tarefas bem definidas.

Nunca sacrificar segurança, qualidade ou integridade para economizar tokens.

---

# 99. ESCOPO ESTRATÉGICO

O objetivo deste adendo não é construir uma plataforma Enterprise completa na primeira versão.

O objetivo é criar uma fundação tecnicamente preparada para evoluir.

Manter:

- Design como prioridade inicial.
- Funcionalidades básicas.
- CRM demonstrativo.
- Assistente de dúvidas.
- Automações simuladas.
- Atendimento demonstrativo.
- Vendas demonstrativas.
- Administração demonstrativa.
- Planos sem cobrança real.

Não antecipar:

- ERP.
- Contabilidade.
- Marketplace.
- Agentes autônomos.
- Infraestrutura distribuída.
- Integrações operacionais.
- Pagamentos reais.
- Soluções especializadas.

A expansão dependerá de validação comercial, feedback, segurança, receita e capacidade técnica.

---

# 100. INSTRUÇÃO FINAL

Consolide este adendo com o Master Prompt v2.0.

Preserve a identidade Saints, a referência visual da Vercel, a utilização de Figma, Supabase, Template Creator e todas as skills solicitadas.

Construa uma arquitetura profissional, modular e evolutiva.

Cada funcionalidade deverá possuir sua própria área de navegação e responsabilidades de backend claramente definidas.

Não desenvolver um aplicativo genérico.

Não desenvolver apenas uma interface visual sem fundação técnica.

Não criar complexidade prematura.

O backend deverá ser robusto o suficiente para sustentar futuras expansões, mas simples o suficiente para ser mantido durante os primeiros estágios da startup.

A autorização atual continua limitada à auditoria e ao planejamento.

Apresente o diagnóstico atualizado, a arquitetura proposta, o mapa de navegação, as dependências, os riscos e o plano de execução.

Aguarde aprovação antes de implementar.

SAINTS

ONE INTELLIGENCE. INFINITE SOLUTIONS.

FIM DO ADENDO OFICIAL — MASTER PROMPT V2.1.