# Histórico de mudanças

## 2026-12-31 · Contraste dos controles do painel

- Corrige o carregamento dos tokens de cor: a política de segurança bloqueava as variáveis CSS inseridas por estilo inline no documento. A paleta agora é declarada no CSS servido pelo site e comparada com `palette.json` por teste unitário, sem flexibilizar a política de segurança.
- Confirma visualmente o fundo e o texto dos estados ativos da Agenda, navegação e ações principais. Orçamentos, Clientes e veículos, Saints IA e Configurações foram inspecionados na prévia local.

## 2026-12-31 · Otimização local de carregamento e navegação

- A home e a página de Estética Automotiva são geradas estaticamente na build; o painel e as rotas com sessão continuam dinâmicos.
- A abertura do painel consulta workspace, vínculos e cabeçalhos em paralelo, preservando a validação de acesso por organização.
- A navegação entre abas mostra progresso acessível e um estado leve de carregamento. A build de demonstração no CI fixa o modo de acesso para refletir o conteúdo estático.
- Lint, tipos, 89 testes unitários e build passaram. Inspeção local em 390 e 1440 px não encontrou overflow ou erros de JavaScript. O teste `automotive-only.spec.ts` ainda contém expectativas de textos antigos da home e falha por isso.

## 2026-12-31 · Cadastro com acesso imediato

- Novos cadastros provisionam automaticamente o workspace automotivo e abrem `/app` com a organização selecionada. O login também provisiona o espaço quando uma conta antiga ainda não o possui. A tela de espera por ativação da equipe foi retirada. A migration `20261231120000_automotive_self_serve.sql` associa espaços anteriores com Dono ao segmento. Com autorização do fundador, as 30 migrations pendentes foram aplicadas ao Supabase Saints; as 36 versões remotas correspondem às locais.
- Corrige a barra de ferramentas do workspace para exibir a busca, restabelecendo a tipagem e o build. Atualiza a expectativa do teste de remarcação para o estado `cancelled` já usado pela Agenda.
- Novas contas entram no onboarding na mesma sessão, sem envio obrigatório de e-mail. Removidos a tela de espera e o reenvio de confirmação. A rota antiga leva ao login e os links já emitidos continuam válidos até expirar.
- O cadastro pede nome, e-mail e senha; a configuração do estúdio ocorre no onboarding. A checagem externa de senhas faz uma segunda tentativa e não interrompe o cadastro se o serviço estiver indisponível; senhas identificadas como vazadas continuam bloqueadas. O formulário informa quando o e-mail já pertence a uma conta e indica a entrada com a senha existente.
- A pedido do fundador, foram excluídas as 7 contas do projeto Supabase Saints e seus dados vinculados. As contagens verificadas depois foram zero para usuários, sessões, espaços, organizações e registros comerciais existentes nesse ambiente. Os limites por IP foram ampliados para 300 requisições de login/renovação e 60 de cadastro por 5 minutos.

## 2026-12-28 · Sprint 6 · Diagnósticos comerciais da Saints IA e ativação controlada em staging

- Adiciona os dois diagnósticos comerciais na Central operacional da Saints IA (`src/features/assistant/ai-diagnostics.ts`, `src/features/assistant/ai-operations-contract.ts`, `src/server/modules/assistant/operations.ts`, `src/features/assistant/OperationalAssistantPanel.tsx` e `src/styles/saints-ai-ops.css`):
  - **Janelas livres da semana (`diagnose_weekly_open_slots`):** analisa boxes ativos e reservas/bloqueios da semana (`pending_confirmation`, `confirmed`, `blocked`) via atalho `"Onde tenho janela livre esta semana?"`, descartando dias passados, horários já decorridos e janela após as 18h, tratando domingo com `include_sunday = false` e gerando links contextuais para a Agenda (omitindo `novo=1` para `viewer`).
  - **Orçamentos sem resposta há +3 dias (`diagnose_stale_quotes`):** filtra orçamentos enviados sem decisão há mais de 3 dias em ordem do mais antigo ao mais recente via atalho `"Orçamentos sem resposta há +3 dias"`, com ação direta `"Preparar WhatsApp"` (`AiReadDataCardAction`, oculta e bloqueada `403` para `viewer`) abrindo rascunho editável (`WhatsAppDraftCard`) com link reativo `wa.me`, aviso explícito de confirmação humana e zero envio/navegação automáticos; endurece `buildWhatsAppDraft` para falhar fechado (`404`) em `quote_id` inválido ou de outra organização e ajusta a semente `quotes.mariana` em `src/server/open-studio/quotes.ts` para 4 dias atrás em `SAINTS_DEMO_MODE=1`.
- Cria o guia de ativação controlada em staging (`docs/ai/AI_STAGING_ACTIVATION.md`, referenciado em `docs/HOMOLOGACAO.md` e `docs/SAINTS_AI.md`) documentando o portão `SAINTS_DEMO_MODE`, ordem de migrations, variáveis do servidor, comportamento da trava `SITE_ENVIRONMENT` em `gemini-gateway.ts` vs `media-provider.ts` e o checklist de `503 media_provider_unconfigured`, cota 30d (`20` fotos / `5` vídeos -> `429`) e trilha em `organization_ai_tool_audits` sem chamadas reais ao Gemini fora de autorização explícita (`backend/.env` ausente neste checkout).
- Amplia testes unitários (`tests/unit/ai-operations-contract.test.mjs`), fixture autenticada (`tests/fixtures/supabase.mjs` com `staleQuote` e `POST /test/seed-ai-media-quota`), suíte E2E autenticada (`tests/auth/saints-ai-operations.spec.ts`) e prévia `SAINTS_DEMO_MODE=1` (`tests/studio-preview.spec.ts`), preservando integralmente todas as entregas locais das Sprints 1–5 (`HEAD` em `c2946bf`, sem commits, pushes, migrations remotas ou deploys).

## 2026-12-27 · Sprint 5 · Checklist fotográfico no Hoje, retorno inteligente no WhatsApp e arraste opcional na Agenda

- Adiciona checklist fotográfico de entrada e entrega no painel **Hoje** (`StudioAttendanceChecklist`, `StudioTodayWorkspace.tsx`, `src/styles/studio-today.css` e `supabase/migrations/20261227183000_studio_attendance_photo_checklist.sql`) com notas de avarias pré-existentes (`pre_existing_damage_notes`, até 1.200 caracteres), checkbox de consentimento para divulgação (`promo_consent` / `promo_consent_at`), tabela `organization_service_attendance_photos`, bucket privado `studio-attendance-photos` (limite de 5 MiB, validação de MIME e magic bytes para JPEG/PNG/WebP e teto de 6 fotos por etapa com bloqueio `FOR UPDATE` nas RPCs `SECURITY DEFINER`), URLs assinadas de curta duração no modo real (`createSignedUrls` / `createSignedUrl`) e tokens locais fail-closed em `SAINTS_DEMO_MODE=1`, com DDL de `storage` protegido por `to_regclass` para execução limpa no PGlite.
- Atualiza o retorno manual no WhatsApp (`suggestReturnMaintenanceTip` e `buildSmartReturnWhatsAppDraft` em `src/features/operations/studio-today-contract.ts`, hidratação de `last_service_at` em `src/server/modules/operations/studio-today.ts` e `StudioReturnsPanel.tsx`) para pré-preencher o rascunho editável com cliente, modelo, placa, último serviço, data e sugestão de manutenção por categoria, com botão **Restaurar rascunho**, abertura manual via `wa.me` sem envio automático e preservação integral de `defaultReturnWhatsAppMessage`.
- Adiciona arraste opcional por ponteiro na visão **Dia** da Agenda (`AgendaDayGrid.tsx`, `AgendaWorkspace.tsx` e `src/styles/agenda.css`) entre horários e boxes em desktop e tablet (`> 720px`), com posicionamento otimista, rollback visual imediato e alerta em português em caso de conflito `409` (`slot_conflict` / `conflict`), preservando o botão **Remarcar** acessível com paridade completa de teclado e toque.
- Mantém isolamento estrito por `organization_id` (RLS, políticas de bucket e revalidação no servidor), modularização em `src/server/open-studio/` (`store.ts`, `runtime.ts`, `today.ts`) e paridade na fixture autenticada (`tests/fixtures/supabase.mjs`) com contrato exato de `@supabase/storage-js@2.119.2`, preservando integralmente as entregas locais das Sprints 1–4 (`HEAD` em `c2946bf`, sem commits, pushes, migrations remotas ou deploys).

## 2026-12-27 · Sprint 4 · Preços por porte, pacotes/combos, Pix do sinal e comprovante PDF

- Adiciona tabela opcional de preços sugeridos por porte do veículo (`hatch`, `sedan`, `suv`, `picape`) em centavos inteiros (`0..999.999.999`, sem float) e suporte a pacotes/combos (`is_package`, `package_items`) na migration `supabase/migrations/20261227120000_catalog_sizes_packages_and_quote_receipt.sql`, em `src/features/workspace/catalog-contract.ts`, `src/server/modules/organizations/catalog.ts`, `src/features/workspace/StudioCatalogSettings.tsx` e `src/features/commercial/StudioQuoteEditor.tsx`, preservando a imutabilidade dos valores já salvos em orçamentos existentes (`commercial_document_versions`).
- Adiciona configuração opcional da chave Pix do sinal do estúdio (`organization_business_profiles.pix_key` via `PATCH /api/v1/organizations/[organizationId]/studio-profile`, reutilizando `pixKey` de `src/features/workspace/business-profile.ts` e `StudioPixSettings.tsx`) com isolamento estrito por organização e comportamento apenas informacional/de cópia (**Copiar Pix**), sem cobrança ou processamento automático de pagamento.
- Adiciona comprovante pós-aprovação (`ApprovedQuoteReceiptPanel`) em `/o/[token]` e no detalhe interno do orçamento aprovado, exibindo resumo da reserva vinculada (quando existir), chave Pix opcional com botão **Copiar Pix** e botão **Baixar / Imprimir comprovante (PDF)** com `@media print` em fundo claro e alto contraste em `src/styles/quotes.css`.
- Cria a função `saints_private.quote_approved_receipt` e a RPC `public.read_studio_quote_receipt` (`SECURITY DEFINER`) para permitir que `owner`, `member` e `viewer` do estúdio consultem o comprovante aprovado mesmo sob a política restritiva `studio_profile_settings`, mantendo as 6 chaves originais em `read_studio_quote_link` antes da aprovação.
- Atualiza o runtime em memória (`src/server/open-studio/`) e a fixture autenticada (`tests/fixtures/supabase.mjs`) com paridade completa para preços por porte, pacotes, `pix_key` e comprovante aprovado, mantendo todas as entregas estritamente locais na working tree (sem commits, pushes, migrations remotas ou deploys).

## 2026-12-25 · Sprint 1 de UI/responsividade, testes e documentação

- Alinha `tests/automotive-only.spec.ts` ao hero orbital atual de `/` (`HomeOrbitalHero`) e à página `/estetica-automotiva` após os commits `730cef4`–`c2946bf`, mantendo cobertura de acesso livre (`Entrar` -> `/app`), ausência de login/cadastro e termos legados, responsividade em `390px`/`1440px` e redirecionamentos de rotas antigas.
- Atualiza `docs/PROJECT_STATE.md` e `docs/DECISIONS.md` separando o estado atual (estúdio aberto em memória + Etapa 10 da Saints IA + Sprint 1 de UI/responsividade) da fase anterior autenticada (Etapas 06.1–09).
- Registra as correções da Sprint 1 de UI/responsividade: espaçamento superior de `/estetica-automotiva` sob o cabeçalho flutuante, preenchimento do grid de 3 boxes em **Hoje**, menu móvel em tablets (`768px`–`820px`) e alvos mínimos de toque de `44px` nos atalhos rápidos.

- A seção “O que a Saints resolve no seu estúdio” resume os benefícios em três cartões.

- Removidos os três cartões de texto abaixo da demonstração de recursos na página de Estética Automotiva.

- A página de Estética Automotiva deixa de exibir o bloco “Recursos para seu estúdio”.

- A página de Estética Automotiva deixa de exibir a seção “Do orçamento ao retorno de manutenção”.

- `robots.txt` e `sitemap.xml` usam o perfil e a origem do servidor em execução, inclusive quando o mesmo build é reutilizado entre ambientes.
- Remove do lockfile a referência à skill `apple-design`, retirada do repositório.

- A página inicial apresenta a Saints como plataforma de gestão com IA. As demonstrações, a rotina do estúdio e as perguntas sobre estética automotiva agora ficam na página do segmento, acessível pelo menu Soluções.

- A Etapa 1 da evolução multissetor documenta o estado da Estética Automotiva e amplia a regressão do cadastro de cliente até a entrega e o retorno, incluindo decisão pública de orçamento e confirmação de alteração pela Saints IA.

- A página inicial remove dois textos de acesso e o cartão do Google Maps deixa de exibir o rótulo acima do título.

## Saints · Estética Automotiva

- A prévia local usa a mesma origem no navegador e no servidor para carregar Clientes e veículos. Os itens fictícios dos orçamentos seguem o contrato da página pública de aprovação.
- A página inicial perde as estrelas, a grade do topo, divisórias decorativas e rótulos redundantes.

- Os seis módulos do painel adotam o acabamento cromado da página inicial. A Saints IA destaca a aba ativa, o histórico e o campo de mensagem. Clientes e veículos passa a exibir apenas a navegação do estúdio.

- A página inicial apresenta o estúdio em uma grade interativa com três boxes de demonstração, orçamento, canais de contato e etapas do pátio. Entrar abre o painel livre em /app.
- A navegação destaca o módulo ativo. A home respeita movimento reduzido e mantém o texto legível durante a rolagem.

## 2026-12-19 · Preparação para Cloudflare

- Adiciona configuração inicial do OpenNext para Cloudflare Workers. A publicação depende da geração do pacote e da configuração dos serviços hospedados.

## 2026-12-19 · Reativação da Saints IA operacional em qualquer segmento 10

- Reativa a **Saints IA** no menu lateral e em um botão global no cabeçalho (`AssistantQuickLauncher`) com drawer acessível em qualquer tela autenticada e acesso em tela cheia (`/app/assistant`) tanto para **Estética Automotiva** quanto para workspaces gerais sem segmento.
- Adiciona a **Central operacional Saints IA** (`OperationalAssistantPanel`) com ajuda adaptada ao segmento, consulta a dados reais isolados por organização, confirmação humana obrigatória em 2 etapas (**Prévia Antes / Depois** com **Confirmar ação** e **Cancelar**) e registro de auditoria (`organization_ai_tool_audits`), mantendo `update_service_price`, `update_box` e `update_workspace_settings` restritos ao Dono (`403` para Recepção/equipe e somente leitura para `viewer`).
- Adiciona rascunho editável de WhatsApp com telefone verificado e link manual `wa.me` reativo (sem envio automático) e geração de fotos e vídeos com biblioteca de ativos por organização (`organization_ai_media_assets`), cota de 30 dias (`20` fotos / `5` vídeos), identificação explícita de modo simulado quando sem provedor configurado e resposta limpa `503 media_provider_unconfigured` em modo estrito.

## 2026-12-19 · Restauração da página inicial

- Restaura a apresentação original da Saints com os botões Entrar e Criar conta. A página explicativa segue em Soluções → Estética Automotiva, e a área logada oferece o painel automotivo.

## 2026-12-19 · Saints para Estética Automotiva

- Concentra o site, o cadastro e o painel em Estética Automotiva. Soluções abre a página sobre orçamentos, agenda por box, atendimento e manutenção.
- Retira as páginas e a navegação da oferta empresarial anterior. O fluxo do estúdio mantém clientes, veículos, orçamentos, agenda, retornos e configurações.
- Configura Estética Automotiva como segmento padrão para novas organizações e preserva os registros existentes.
- Mantém a reserva selecionada depois de agendar a partir de um orçamento aprovado, inclusive ao atualizar a página.

## 2026-12-19 · Dados do piloto de Estética Automotiva 09

- Adiciona painel de equipe, CSV e registro da rotina anterior por estúdio.
- Calcula indicadores a partir de orçamentos, Agenda, operação e retornos. A taxa de faltas usa horários decorridos elegíveis.
- Adiciona seed local com dois estúdios de demonstração e amplia a jornada autenticada do Playwright.

## 2026-12-19 · Operação do dia e lista de retorno manual 08

- Torna **Hoje** (`/app`) a tela inicial pós-login dos estúdios de Estética Automotiva, exibindo indicadores do dia, veículos agrupados por box com descrição detalhada do serviço e linha de progresso com horários (`Chegada -> Em execução -> Pronto -> Entregue`), preservando o workspace padrão para contas sem segmento.
- Bloqueia a entrega na interface, na API (`422`) e no banco (`P0422`) quando não há data de próxima manutenção nem justificativa explícita, sugere a data conforme o serviço, atualiza **Último serviço** e **Próxima manutenção** no veículo em **Clientes e veículos** e cria automaticamente a tarefa na **Lista de retorno manual**.
- Adiciona a **Lista de retorno manual** em **Hoje** e ao lado de **Clientes e veículos**, com editor de mensagem para abertura manual do WhatsApp (`wa.me`, sem envio automático) e conclusão registrando se o contato gerou nova reserva (`generated_reservation`), protegida por RLS e isolamento por estúdio.

## 2026-12-19 · Agenda por box de Estética Automotiva 07

- Adiciona a rota `/app/agenda` com grade diária por box (`Dia`) e visão semanal completa (`Semana`, com filtro por box e alternância `Seg–Sáb` / `Seg–Dom`), preservando contexto da organização na URL.
- Permite reservar box a partir de um orçamento aprovado (`Reservar box`), por clique em horário livre na grade ou pelo botão `+ Nova reserva`, além de registrar bloqueios operacionais com descrição detalhada do serviço no dia, suporte a serviços de vários dias (`Dia 1/2`, `Dia 2/2`) e painel lateral de detalhes com confirmação, remarcação, edição de descrição, registro de falta, cancelamento e histórico.
- Protege a integridade de horários no servidor e no banco com `btree_gist` (exclusão parcial por box e intervalo), RLS por estúdio, auditoria por eventos e respostas `409` em reservas simultâneas.

## 2026-12-19 · Orçamentos de Estética Automotiva 06

- Adapta propostas do workspace para orçamentos com cliente, veículo, itens, validade, filtros por status e histórico de decisão.
- Adiciona compartilhamento manual pelo WhatsApp ou por cópia de link. O cliente decide sem conta e o banco aceita apenas uma decisão por versão enviada.
- Calcula totais em centavos no servidor e no banco. O link público usa um token aleatório, com somente o hash armazenado.

## 2026-12-18 · Cadastros de Estética Automotiva 05

- Reorganiza Configurações do estúdio com o segmento ativo e as seções de serviços, boxes e equipe. O Dono pode cadastrar, editar, desativar e reativar serviços e boxes.
- Exibe serviços ativos no fluxo de novos orçamentos e boxes ativos na Agenda. A desativação preserva o cadastro e os valores dos documentos já salvos.
- Armazena preços base em centavos e protege leitura e edição com permissões por organização no servidor e no banco.

## 2026-12-18 · Clientes e veículos de Estética Automotiva 04

- Reaproveita os contatos do CRM para cadastrar clientes e vincular vários veículos por pessoa. A busca do estúdio aceita nome, WhatsApp com ou sem máscara e placa com ou sem hífen.
- Normaliza a placa, impede duplicidade por estúdio e protege o vínculo com chave composta e RLS. O detalhe mostra os veículos e reserva espaço para último serviço e próxima manutenção.

## 2026-12-18 · Acesso ao estúdio de Estética Automotiva 03

- Aplica ao workspace o segmento de Estética Automotiva e o menu de Dono e Recepção. O login abre diretamente o único estúdio da conta.
- Adiciona convites de equipe, desativação imediata do vínculo e registro de ativações e consultas de suporte pela equipe Saints.

## 2026-12-18 · Site comercial de Estética Automotiva 02

- Adiciona Soluções por segmento à home da Saints e ao menu. A página de Estética Automotiva apresenta o piloto e abre o WhatsApp com uma mensagem de interesse.
- Usa o cabeçalho e o rodapé da landing, um catálogo único de segmentos e o sitemap condicionado à indexação de produção.

## 2026-12-18 · Diagnóstico Estética Automotiva 01

- Mapeia a base compartilhada, propostas de adaptação e riscos de isolamento. Os 12 testes locais de banco passaram. A cobertura por tabela permanece parcial.

## 2026-12-18 · Revisão de arquivos e especificações

- Mantém a V2.0 e a V2.1 como referências de requisitos e consolida a V1.0 em uma única cópia arquivada.
- Remove a versão arquivada da V2.0 substituída pela versão atual, três relatórios redundantes e uma imagem mobile sem referência no checkout.
- Verifica os links locais de 51 arquivos Markdown e confirma a ausência de referências à imagem removida. A varredura do checkout com Gitleaks passou.

## 2026-12-16 · Página Expressa e Motor de Avaliações no Google

- Adiciona configuração do link oficial de avaliação do Google (`g.page` e `search.google.com/local/writereview`) e intervalo mínimo em Minha Empresa, com edição restrita a proprietários e administradores.
- Integra o convite neutro ao encerramento da negociação ganha, com prévia do texto e do destino, prevenção de duplicidade no banco, intervalo mínimo por contato, opt-out, cancelamento de pendentes, recuperação de falhas sem duplicar e exclusão de histórico por contato.
- Adiciona página paralela opcional de feedback privado sem filtro de nota nem bloqueio do link oficial, redirecionamento com contagem de cliques sem cookies e registro manual semanal de avaliações públicas.
- Integra a Página Expressa de Captação em Minha Empresa, com aprovação de versão, publicação e retirada por slug, prévia privada, botão do WhatsApp e contagem diária de visitas e cliques sem cookies.

## 2026-12-15 · Painel Hoje e primeiros passos

- Mostra os retornos de hoje e atrasados, os orçamentos em aberto e a ação de registrar um orçamento no Essencial e no Pro.
- Acompanha a criação do primeiro orçamento, o agendamento do retorno e a primeira proposta revisada com base nos registros salvos no workspace.
- Remove duas cópias idênticas da documentação arquivada. As referências principais permanecem disponíveis.

## 2026-12-14 · Totais no Kanban

- Permite editar valores nos cards do Essencial e do Pro. Exibe o total estimado e o confirmado das colunas correspondentes, considerando os filtros em todas as páginas.
- Mantém valores antigos como estimativas até confirmação manual. Sinaliza cards fechados pendentes e mostra a proporção de confirmações.

## 2026-12-14 · Respostas rápidas no Atendimento

- Adiciona atalhos de Pix, localização, serviços e preços e agendamento em conversas assumidas. Cada atalho lê o perfil salvo e acrescenta texto ao rascunho para revisão.
- Adiciona chave Pix, endereço e instruções de agendamento em Minha Empresa, com edição reservada a proprietários e administradores. O banco contabiliza o uso por tipo e episódio em uma tabela privada.
- Explicita no prompt da Saints IA que a conversa geral atende assuntos de qualquer nicho. Os modos de atendimento seguem o perfil comercial da organização.

## 2026-12-14 · Lead quente e transbordo humano

- Adiciona a fila persistida de Atendimento com motivo do transbordo, marcação de lead quente, responsável e tempo de espera até a primeira atribuição.
- Pausa as respostas automáticas quando a equipe precisa assumir, com devolução explícita do controle à IA.
- Registra o resultado de um aviso por episódio e mantém a pendência acessível quando a tentativa falha.

## 2026-12-13 · Testar minha IA

- Adiciona um chat de simulação em Minha Empresa para testar preços, horários e regras usando o perfil comercial recém-salvo.
- Isola as perguntas e respostas das conversas reais e mantém bloqueados os fluxos de mensagem, CRM, alertas e indicadores comerciais.
- Registra em telemetria privada quais empresas testam o simulador depois de salvar o perfil.

## 2026-12-13 · Monitor de conexão do WhatsApp

- Mostra o estado e a última verificação do WhatsApp no cabeçalho autenticado, com indicação de simulação e estado inconclusivo para leituras ausentes, antigas ou com falha.
- Registra incidentes por organização, reserva um único alerta após dez minutos contínuos de queda e mede a duração até a resposta validada na retomada.
- Adiciona transportes locais simulados e valida o ciclo da queda à resposta da Saints IA com banco e FastAPI de teste.

## 2026-12-12 · Saints Essencial

- Valida senhas de 6 a 12 caracteres no cadastro e na redefinição, mantém a verificação de vazamentos e usa a confirmação de e-mail do Supabase.
- Usa o plano da organização para escolher a navegação, com Essencial como padrão e fallback para bancos anteriores à migration.
- Reúne cinco destinos no Essencial, indicadores em Hoje, ações rápidas e um funil de quatro colunas. Mantém os recursos avançados de vendas no Pro.
- Reúne os dados da empresa em uma tela e simplifica a primeira dobra do cadastro. O perfil da empresa usa permissões por organização.
- Oculta as simulações no menu do app autenticado e preserva o percurso de demonstração.

## 2026-12-05 · Revisão do ecossistema comercial 06.2

- Preserva o rascunho diante de falha de rede e os campos já preenchidos ao escolher um modelo de documento.
- Mantém os vínculos corretos de contatos, empresas e negociações mesmo fora das primeiras opções exibidas.
- Solicita nova confirmação após alterações em ações em lote e valida os campos essenciais de propostas e orçamentos no servidor e no banco.
- Reforça o isolamento do Builder de CRM por workspace, a validação das respostas da IA e o encerramento de requisições demoradas.

## 2026-12-04 · Ecossistema comercial 06.2

- Organiza leads, empresas, contatos e negociações em funis configuráveis com Kanban, tabela, lista, filtros, visualizações salvas e ações em lote.
- Importa e exporta CSV, registra origem e presença digital, explica a pontuação de leads e reúne retornos, respostas e histórico no workspace.
- Gera documentos versionados com PDF e registra a aprovação de uma proposta, fechando a negociação e vinculando o cliente de forma transacional.
- Acrescenta um Builder de CRM com revisão e confirmação, ferramentas comerciais da Saints IA e proteção do histórico e dos vínculos do CRM.

## 2026-12-04 · Fundação da experiência 06.1

- Saints Command reúne rotas autorizadas, busca de pedidos, contatos dos pedidos, modelos e propostas, atalhos de teclado, favoritos e recentes.
- O workspace ativo acompanha a navegação e delimita a agenda e a criação de registros. A criação rápida reaproveita o formulário de orçamento. A personalização inicial pode ser adiada.
- Notificações comerciais e preferências do espaço usam persistência isolada por conta e organização após a migration de experiência.
- A geração progressiva da Saints IA admite a solicitação antes de usar a fila compartilhada e limita resultados pendentes por conta.

## 2026-12-04 · Planejamento da Saints Business Experience

- Documentados o estado da plataforma, os achados, a arquitetura proposta e os critérios das subetapas 06.1–06.6.

## 2026-12-03 · Envio por teclado na Saints IA

- Enter envia a mensagem na Saints IA. Shift+Enter insere uma quebra de linha, e a confirmação de caracteres em composição preserva o rascunho.
- A tela inicial do chat deixa de mostrar os atalhos de agenda, orçamentos e ajuda abaixo das sugestões e os dois avisos abaixo de Novo chat.
- O seletor Assistência fica ao lado de Esforço na caixa de mensagem.
- A prévia pública passa a usar os limites padrão da Saints IA. A mensagem de cota informa quando o limite de uso é atingido.

## 2026-12-03 · Ativação do Gemini em projeto Free

- O cliente oficial usa o destino HTTPS do Gemini e rejeita redirecionamentos. O backend aceita somente chaves publicáveis ou anon na configuração do Supabase.
- Falhas de configuração e de rota usam mensagens genéricas, e as métricas passaram a registrar tokens de raciocínio quando fornecidos.
- Adicionado um teste manual de geração com entrada fictícia e documentação para instalar a chave exclusivamente no backend.

## 2026-12-03 · Interface e personalização da Saints IA

- A área autenticada da IA ganhou navegação lateral, caixa de mensagem central e atalhos compactos, com a identidade cromada da Saints. A base de ajuda autenticada usa a mesma interface quando o provedor externo está desativado.
- Conversas podem ser pesquisadas e renomeadas. O histórico persistente com personalização habilitada também permite favoritar, arquivar, restaurar e avaliar respostas. Conversas temporárias ficam fora do histórico.
- A personalização combina perfis, idioma, tom, detalhamento e esforço. Memórias explícitas têm consentimento, categorias, escopo por projeto, edição e exclusão.
- A reserva persistente existente passa a limitar solicitações por conta também em uma janela de 30 dias após a migration correspondente.

## 2026-12-03 · Consolidação da infraestrutura e da Saints IA

- O FastAPI aplica limites configuráveis por conta e por instalação em uma janela de 30 dias por processo, além das janelas de minuto e dia.
- O CI executa as suítes de autenticação e chat com a aplicação compilada para verificar o comportamento da política de scripts de produção.
- O relatório de auditoria reúne as evidências da revisão, os bloqueios de homologação e os procedimentos para uso em dois computadores.

## 2026-12-03 · Revisão da proposta no primeiro orçamento

- Ao trocar o pedido na Saints IA, a prévia e a confirmação passam a pertencer ao pedido escolhido. Alterar o texto ou o valor exige revisar novamente antes de salvar.
- Links para pedidos indisponíveis agora explicam o problema sem selecionar outro orçamento. Uma falha ao cadastrar o próximo pedido também oculta a confirmação anterior.
- A verificação de prévia confere a política de scripts da landing, do login e da entrada do workspace. Em HTTPS, também verifica o prazo do HSTS.

## 2026-12-03 · Preparação para uso em dois aparelhos

- A Saints IA inclui projetos por conta, vínculos protegidos no banco e importação de projetos da aba com prévia e confirmação.
- O guia de execução local descreve como usar o mesmo commit e o mesmo Supabase no PC e no notebook.

## 2026-12-03 · Jornada de orçamento e acesso seguro

- A rolagem revela conteúdo nas páginas públicas e nas abas do workspace. O conteúdo permanece disponível sem JavaScript e com movimento reduzido.
- A tela Hoje destaca **Novo orçamento** e permite concluir ou reagendar retornos na agenda. A ação **Preparar proposta com IA** abre a assistente com o orçamento selecionado.
- A página inicial mostra um exemplo fictício do pedido à proposta com acesso direto ao cadastro.
- As páginas usam uma política de scripts com nonce por resposta. Versões com origem HTTPS enviam HSTS.
- Uma migration adiciona índices para consultar o histórico por orçamento e localizar os registros de um responsável. O Git ignora conversas privadas do Codex na pasta do projeto.

## 2026-12-02 · Catálogo Stripe

- Criados e verificados no sandbox da Saints os preços mensais ilustrativos de Plus, Pro e Ultra. O roteiro de homologação registra os IDs de teste e as etapas pendentes da integração.

## 2026-12-02 · Página inicial

- O S cromado do canto superior esquerdo passou de 27 para 36 px e ficou mais claro sobre o fundo preto.
- Ao rolar a página, títulos, cartões e etapas aparecem uma vez. Quem usa movimento reduzido ou navega sem JavaScript pode ler todo o conteúdo de imediato.

## 2026-12-01 · Marca da página inicial

- O S de cromo escolhido pelo fundador aparece no cabeçalho, no grafismo principal e no rodapé da página inicial. A imagem usa versões WebP para telas grandes e pequenas.
- O cabeçalho da página inicial exibe apenas o símbolo cromado. O link para o início mantém um nome acessível e uma área de toque de 44 × 44 px.

## 2026-12-01 · Execução local no Windows

- Adicionado o supervisor da tarefa **Saints Local**. O site abre em `http://localhost:3000` e a Saints IA roda em `127.0.0.1:8000`. A tarefa inicia com a sessão do Windows e verifica e reinicia os serviços automaticamente.

## Acesso · Verificação de senhas expostas

- O cadastro e a definição de uma nova senha bloqueiam senhas encontradas em vazamentos. A consulta envia somente o prefixo do hash e a aplicação pede para tentar novamente se a verificação estiver indisponível.

## Saints IA · Projetos, histórico e respostas progressivas

- A barra lateral permite criar projetos, mover conversas e retomar chats anteriores. Abrir um novo chat preserva o histórico. Limpar uma conversa exige confirmação.
- A prévia exibe trechos conforme a resposta é produzida e mantém o aviso de privacidade junto ao envio.
- Ações da Saints permite selecionar um orçamento e registrar alterações de retorno e negociação com as permissões do CRM.

## 2026-11-30 · Visibilidade da senha

- Login e cadastro ganharam a opção de mostrar e ocultar a senha. A confirmação do cadastro tem um controle independente. Os campos começam ocultos.

## 2026-11-30 · Saints IA com Gemini

- A prévia HTTPS autorizada pode usar a interface nova da Saints IA e receber a resposta completa pelo túnel, com o serviço de IA restrito ao servidor.
- A Saints IA responde a perguntas gerais digitadas no chat e usa instruções da plataforma quando forem relevantes.
- A aba Saints IA ganhou chat dedicado, respostas em streaming, interrupção da geração, cópia e atalhos para os módulos da Saints.
- A interface usa apenas a marca Saints IA e informa sobre o processamento externo das mensagens antes do envio.
- O backend FastAPI usa sessão validada do Supabase, limite por usuário e limite global local. A opção de contexto da agenda envia somente contagens.
- A listagem do histórico é compatível com Python 3.12, versão usada no GitHub Actions.
- O histórico e a memória recente são opcionais. A migration adiciona isolamento por conta, exclusão em cascata das mensagens e reserva atômica de cota por usuário.
- A verificação local e o CI ganharam testes Python, auditoria de dependências e Gitleaks. A demonstração interna e os ambientes públicos continuam usando a base local da Saints até configuração autorizada.

## 2026-11-30 · Do cadastro ao primeiro orçamento

- A página inicial e **Como funciona** apresentam o percurso de registrar um pedido, marcar um retorno e revisar uma proposta.
- A configuração do espaço leva ao primeiro orçamento. A Saints reutiliza um modelo salvo ou cria o modelo inicial de serviços com proteção contra duplicação por organização.
- Os pedidos salvos têm confirmação e atalhos para o registro e a agenda. A criação de exemplos fica na demonstração interna, e o catálogo autenticado mostra modelos e contatos gravados.
- A agenda usa o fuso do espaço para separar atrasados, hoje, próximos sete dias e pedidos sem data. As ações de concluir e reagendar ficam no pedido, com histórico e formulário atualizados após a gravação.
- O menu prioriza **Hoje**, **Orçamentos** e **Saints IA**. A assistente usa perguntas do dia a dia e direciona a pessoa à ação correspondente. O rascunho de proposta preserva a revisão antes do salvamento.

## 2026-11-29 · Saída da conta

- Adicionado **Sair da conta** ao cabeçalho do workspace e à configuração inicial do espaço.

## 2026-11-28 · Sessão e atalhos do workspace

- Adicionada a opção de manter a sessão no navegador para cadastro, acesso por senha e login social. Usuários com sessão válida voltam ao workspace pela tela de login.
- Os atalhos da Agenda de retornos e de Primeiros passos usam botões compactos, com áreas de toque preservadas em celulares.
- Verificado o cadastro imediato quando o provedor retorna uma sessão sem confirmação. A ativação depende da política de autenticação configurada no Supabase.

## 2026-11-28 · Acesso privado da Saints

- Encerrada a publicação da demonstração. A landing leva diretamente ao cadastro e ao login. As rotas de demonstração respondem com redirecionamento para o login fora do ambiente interno de testes.
- O início do login social usa POST de mesma origem e mantém a troca PKCE. Login, cadastro, recuperação e callbacks têm políticas contra cache e envio de referência. O cliente Supabase do servidor solicita dados sem cache.
- O CRM autenticado apresenta erro de armazenamento quando a conexão falha e mantém a criação vinculada a uma organização. Os ambientes hospedados exigem configuração do Supabase.

## 2026-11-28 · Piloto do primeiro orçamento à oferta

- Preparado acesso social por Google e GitHub com PKCE e ativação por configuração.
- Adicionados conclusão, reagendamento, encerramento e reabertura de negociações. A agenda usa o fuso do workspace e exibe negociações abertas.
- A Saints IA prepara uma oferta editável a partir de uma oportunidade. A versão confirmada pode ser consultada no CRM.
- A demonstração inclui acompanhamento fictício na mesma aba. Os planos aparecem na página dedicada.

## 2026-11-28 · CRM piloto para prestadores de serviços

- Ligados os modelos do CRM ao cadastro de oportunidades com contato, etapa e data de retorno.
- Adicionada agenda de hoje, atrasos e oportunidades sem próximo passo no painel.
- Adicionada migration incremental com vínculo ao CRM e à organização, RLS e revisão de gravação.
- A demonstração mantém o percurso fictício na mesma aba e oferece acesso à oportunidade pelo painel.

## 2026-11-28 · Responsividade da prévia

- Ajustados o espaço útil em tablets, a altura dos menus em telas baixas e o acesso por toque aos controles.
- Formulários usam texto de pelo menos 16 px em telas de toque. A tabela de contatos do CRM pode receber foco por teclado.
- A landing usa o WebP de 9.198 bytes também em tablets de baixa densidade até 820 px.
- A suíte de navegador passou com 40 cenários. Emulação de Pixel, iPhone e iPad verificou toque, campos e prévia do CRM.

## 2026-11-28 · Preparação de homologação V2.1

- Corrigida a política de referência do callback de autenticação e o retorno de links vencidos de recuperação.
- Adicionados testes para PKCE, renovação e revogação da sessão. A suíte autenticada roda em paralelo com a prévia do desenvolvedor.
- As capturas automatizadas ficam nos resultados de teste, preservando as capturas de referência da documentação.
- Incluídas as cinco skills prioritárias da Saints e atualizado o escopo das minutas de privacidade e segurança.

## 2026-11-28 · MVP V2.1

- Aplicada a precedência dos Master Prompts V2.0 e V2.1. Registrados os contratos de API, as decisões arquiteturais e as condições de homologação.
- Adicionadas rotas públicas independentes, navegação agrupada no workspace e subpáginas de módulos com conteúdo próprio.
- Acrescentadas migrations de organizações e CRM com papéis por associação, RLS e controle de revisão. A área privada salva, lista, edita e exclui modelos conforme a permissão.
- A Saints AI privada usa uma API autenticada com respostas da base local. As operações usam simulações com condições, prévia e histórico local.
- Reduzido o peso das fontes Geist com subconjuntos latinos. Incluídos testes de integração do CRM, contratos de API, isolamento e concorrência.

## 2026-11-27 · Preparação de homologação

- Adicionados perfis de ambiente, verificação de configuração e checagem HTTP da prévia.
- Restringida a configuração pública a chaves de baixo privilégio e os cookies de autenticação a acesso pelo servidor. A indexação pública exige ativação explícita no perfil de produção.
- Convertida a prévia de plataforma da landing para controles nativos que funcionam com JavaScript desativado.

## 2026-11-27 · Validação do MVP

- Acrescentados testes de conta com provedor local simulado, cobertura do esquema de CRM e pipeline de qualidade para GitHub Actions.
- Adicionados o registro de feedback no workspace autenticado e as políticas de acesso correspondentes. A demonstração apresenta uma prévia.
- Separados os estilos da landing dos estilos do workspace, retirado o pré-carregamento da fonte monoespaçada e adicionado um WebP menor para o hero em telas estreitas.

## 2026-11-27 · Entregas 3 a 9

- Fluxos de conta PF/PJ, verificação, recuperação, workspace protegido e onboarding preparados para Supabase Auth.
- Workspace público com CRM por templates, Saints AI e operações demonstrativas. Incluídos planos, configurações e prévia de feedback.
- Páginas de políticas em minuta, preferências de cookies e metadados condicionados ao domínio do ambiente.
- Migration de workspace por proprietário, suíte de isolamento PostgreSQL e testes de navegação, simulação e consentimento.

## 2026-11-27 · Entrega 2

- Criada a landing page local, com hero Órbita, navegação responsiva, demonstração interativa e conteúdo institucional. A bancada passou a responder em `/design-system`.
- Incluídos avisos de acesso e políticas, além de preços marcados como ilustrativos.
- Registrado o protocolo de eficiência e economia de tokens no `AGENTS.md`.

## 2026-11-27 · Entrega 1

- Implementada e validada a fundação visual. A documentação do Design System inclui decisões, medidas e capturas.
- Instalado o Smart Router por usuário, com seleção por complexidade, anúncio de troca, testes simulados e métricas do CLI. Duas seleções reais em modo leitura utilizaram Luna e Sol.
- O serviço de provisionamento local do sandbox não respondeu ao teste independente de validação. O roteador interrompe esse fluxo e conserva o trabalho para revisão.

## 2026-11-27 · Entrega 0

- Preservada a íntegra do Master Prompt definitivo v1.0 e registradas as regras de trabalho dos agentes.
- Documentados o estado do projeto, o acesso aos conectores, a leitura da referência visual e as medições de contraste.
- Submetido o [plano da Entrega 1](docs/MASTER_PLAN.md) para aprovação do fundador.
