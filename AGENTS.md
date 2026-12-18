# Saints

Antes de alterar o projeto, consulte o [Master Prompt V2.0](docs/MASTER_PROMPT_V2.md), o [adendo V2.1](docs/MASTER_PROMPT_V2_1.md) e o trecho pertinente do [plano de trabalho](docs/MASTER_PLAN.md). A V2.1 prevalece nos temas que atualiza. A [V1.0 arquivada](docs/archive/MASTER_PROMPT.md) complementa as versões atuais nos pontos compatíveis. Consulte somente as seções relevantes de cada versão e use a documentação operacional da área para conferir o estado da implementação. Registre mudanças de escopo aprovadas pelo fundador.

Para a execução das etapas 01–05 do Master Development Protocol V1.0, use o [relatório de auditoria](docs/AUDIT_REPORT.md) e os [procedimentos de sincronização](docs/DEVICE_SYNC.md). Registre aprovação de cada verificação com evidência local, simulada ou hospedada.

Para continuar o Intelligence Engine da Saints IA, leia primeiro [AI_PROGRESS.md](docs/ai/AI_PROGRESS.md). Preserve esse registro no Git e mantenha a implantação das migrations e do provedor separada dos testes com dados fictícios.

Para a fundação da experiência, consulte o [estado atual](docs/PROJECT_STATE.md), as [decisões da etapa](docs/DECISIONS.md) e o [relatório 06.1](docs/stages/STAGE_06_01_REPORT.md). A organização selecionada precisa permanecer explícita nos links contextuais e ser revalidada no servidor. Registre o estado da migration por ambiente antes de declarar persistência homologada.

Para vendas, consulte o [relatório 06.2](docs/stages/STAGE_06_02_REPORT.md). Reutilize negociações e propostas existentes, preserve vínculos ao editar funis e use as operações transacionais para conversão, versões e aprovação. Valide escopo, itens, condições e validade de propostas e orçamentos no contrato e no banco. Consulte vínculos explícitos pelo ID dentro do workspace e preserve os limites das listas. Confirme as migrations do ambiente antes de homologar com dados reais.

## Entregas e autorização

- A Entrega 0 cobre auditoria e planejamento. O fundador autorizou todas as entregas locais do Master Prompt, com avanço contínuo entre elas. Registre evidências e pendências em cada marco.
- A Etapa 1 cobre a fundação visual e a Etapa 2 cobre a landing. Siga a ordem atualizada da seção 96 da V2.1 para as etapas seguintes.
- A Entrega 2 local foi aprovada pelo fundador em 27 de novembro de 2026.
- Preserve trabalho anterior. Ao localizar outro checkout, arquivo de marca ou biblioteca Figma, inventarie seus componentes e suas alterações locais antes de propor reaproveitamento ou substituição.
- Obtenha autorização específica para escrita no Figma, criação de recursos externos, migrations remotas e deploy. Preserve dados, histórico e alterações de terceiros. Mantenha credenciais fora do código, dos artefatos públicos e dos relatórios.
- O fundador autorizou criar o repositório GitHub Saints e enviar a versão validada após concluir o trabalho local. O pacote ZIP deve representar a mesma versão.
- A cada entrega validada, sincronize o repositório privado `Saints777675/Saints` com a pasta Saints do computador, abra a pasta atualizada no VS Code e salve em Downloads um ZIP do mesmo commit. Preserve alterações locais e mantenha credenciais fora do pacote.
- Ao encerrar uma conversa de trabalho na Saints, confira o commit local e o remoto e disponibilize o ZIP correspondente em Downloads. Se a versão não mudou, reutilize o arquivo verificado.

## Produto e interface

- Escreva a interface em português brasileiro. Centralize o nome provisório Saints, a proposta “Simplifique o trabalho. Multiplique o potencial.” e os metadados de marca na configuração do produto.
- Use a captura de referência da landing da Vercel identificada no plano como fonte principal para composição, grid, hierarquia e profundidade. Desenvolva grafismos próprios da Saints, com superfícies pretas, luz prateada, espaço negativo e uma ação principal bem definida.
- Compartilhe tokens semânticos e componentes entre telas. Verifique contraste sobre a superfície real, foco visível, navegação por teclado, leitura de erros, áreas de toque e movimento reduzido. Use microinterações para explicar mudança de estado ou confirmar uma ação.
- Priorize o primeiro carregamento em dispositivos de entrada. Dimensione imagens e fontes, limite JavaScript no cliente e meça o custo antes de incorporar animação, 3D ou bibliotecas adicionais.

## Engenharia e revisão

- Organize a aplicação como monólito modular. Isole composição de páginas, componentes compartilhados, configuração e módulos de negócio. Crie um módulo quando houver uma funcionalidade aprovada que o utilize.
- Mantenha os serviços do servidor e seus contratos descritos em [Arquitetura do backend](docs/BACKEND_ARCHITECTURE.md). Preserve rotas independentes e reutilize os serviços entre a composição no servidor e a API versionada.
- Identifique demonstrações e dados fictícios na interface. Pagamentos, envios de mensagens e automações operacionais dependem de escopo e autorização próprios. Quando houver persistência, valide associação à organização no servidor, aplique RLS e teste o isolamento entre organizações.
- Execute os testes pertinentes à mudança. Para UI, inclua tipos, lint, build, inspeção renderizada, teclado, responsividade e revisão visual. Registre comandos, resultados, limitações, decisões e pendências. Diferencie métricas de laboratório e de uso real.
- Atualize a documentação que orienta o trabalho e o [histórico de mudanças](CHANGELOG.md) a cada entrega. Consulte a skill pelo conteúdo antes de atribuir a ela qualquer trabalho.
- Use somente as [skills da Saints](.agents/skills/) pertinentes à mudança. A V2.0 e a V2.1 são critérios integrais de aceite para o escopo em andamento.

## Smart Router

O fundador aprovou a instalação global e escolheu roteamento automático. Para tarefas pelo CLI, use o Smart Router, indique o modelo e o esforço selecionados e informe cada troca automática no momento em que ocorrer. A troca dispensa nova autorização. O roteamento de modelo preserva as autorizações específicas da tarefa. Consulte o [guia do roteador](tools/codex-smart-router/README.md).

## Eficiência e qualidade

- Consulte este arquivo e a documentação relevante. Leia apenas os trechos e as skills necessários para a tarefa.
- Reutilize componentes, funções e estruturas. Faça alterações pontuais e verificáveis, preservando código existente e evitando abstrações redundantes.
- Mantenha respostas e relatórios objetivos. Referencie decisões já registradas. Execute testes pertinentes a cada alteração e verificações completas nos marcos de entrega.
- Quando uma tarefa exigir raciocínio significativamente superior, recomende a troca de modelo ou de nível antes de prosseguir.
- Preserve segurança, qualidade visual, acessibilidade, performance, confiabilidade e manutenibilidade em todas as decisões de economia de tokens. Siga o Master Prompt e o planejamento aprovado.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
