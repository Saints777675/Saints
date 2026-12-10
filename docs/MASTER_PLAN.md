# Saints · Entrega 0 — Auditoria e planejamento

O [planejamento Saints Business Experience](SAINTS_BUSINESS_EXPERIENCE.md) reúne o estado auditado em 4 de dezembro de 2026 e a proposta para as subetapas 06.1–06.6. A Entrega 0 abaixo permanece como registro histórico.

**Organização da Saints IA.** O fundador pediu projetos na barra lateral, retenção de conversas ao iniciar outro chat, limpeza confirmada e respostas progressivas. O envio informa o processamento externo na própria interface. A assistente pode encaminhar a edição para controles do produto que verificam as permissões e pedem confirmação.

**Do cadastro ao primeiro orçamento.** O fundador aprovou priorizar o percurso de quem nunca usou CRM ou IA. A experiência autenticada destaca **Hoje**, **Orçamentos** e **Saints IA**. O formulário inicial reaproveita o módulo de CRM e os recursos de simulação continuam identificados. A validação do percurso e do piloto segue o [roteiro de homologação](HOMOLOGACAO.md).

**Sessão e atalhos do workspace.** O fundador solicitou cadastro sem confirmação, entrada por Google, opção de continuar conectado e um link compartilhável. O workspace continua exigindo autenticação. A interface da Visão geral usa botões compactos na agenda e em Primeiros passos. As dependências do provedor estão no [roteiro de homologação](HOMOLOGACAO.md).

**Acesso privado.** O fundador retirou a demonstração pública e pediu cadastro e login reais por e-mail e senha, Google e GitHub. O fluxo público vai ao login e cadastro. O material demonstrativo anterior fica disponível somente na configuração interna de testes. A ativação depende do projeto Saints, dos provedores OAuth e de um remetente transacional. [Configuração do acesso](HOMOLOGACAO.md)

**CRM piloto.** O escopo de CRM Operacional, Acesso, Saints IA e Pagamentos orienta a evolução. O prompt Piloto do Primeiro Orçamento à Oferta define a prioridade desta entrega. O checkout local compilou antes da implementação. A comparação com `e0bae48` identificou 24 diferenças de conteúdo, incluindo regressões em testes e responsividade. A versão de entrega reaplicou o trabalho do CRM sobre `e0bae48` em uma cópia isolada e preservou os testes publicados de PKCE e as verificações responsivas. As divergências anteriores foram preservadas no backup local durante a sincronização do checkout principal.

**Atualização V2.1 · 28 de novembro de 2026.** Os documentos [V2.0 arquivada](archive/MASTER_PROMPT_V2.md) e [V2.1](MASTER_PROMPT_V2_1.md) prevalecem nos pontos que atualizam. A autorização posterior do fundador liberou o avanço contínuo do trabalho local e reservou a publicação no GitHub para o pacote validado. O diagnóstico abaixo preserva a evidência da fundação original.

| Etapas da V2.1 | Resultado local | Dependência externa |
| --- | --- | --- |
| 0–2 · Auditoria, design e landing | Fundação reaproveitada, referência mantida, navegação pública independente | Inspeção completa do Figma depende do limite da conta |
| 3–5 · Backend, conta e navegação | Módulos de servidor, API v1, organizações, papéis, RLS e rotas protegidas | Homologar com um projeto Supabase da Saints |
| 6–8 · CRM, Saints AI e operações | Modelos versionados por organização, FAQ privada autenticada e simulações locais | CRM operacional e IA externa pertencem a evoluções do produto |
| 9–10 · Planos, políticas e qualidade | Planos ilustrativos, minutas, SEO, testes de navegador, API e banco | Revisão jurídica, e-mails e métricas de campo dependem de homologação |

As decisões, rotas, segurança e recuperação estão em [Arquitetura do backend](BACKEND_ARCHITECTURE.md). As evidências e limitações ficam no [relatório do MVP](MVP.md).

Na revisão de homologação, a consulta ao Figma confirmou a existência de uma página no arquivo. O limite de chamadas do plano Starter interrompeu a inspeção de componentes, tokens e protótipos. O Design System local permanece como referência para a implementação. As cinco skills prioritárias da V2.0 estão em [`.agents/skills`](../.agents/skills/). O Supabase conectado ainda não listou um projeto Saints.

**Entrega 2.** O fundador autorizou a landing page local em 27 de novembro de 2026. A execução e os resultados estão no [relatório da landing page](LANDING_PAGE.md).

Em 1º de dezembro de 2026, o fundador escolheu o S de cromo polido para a assinatura e o grafismo da página inicial e solicitou uma prévia pública para conferir a troca.

**Entregas 3 a 9.** O fundador autorizou o avanço contínuo das entregas locais. O estado da implementação, a configuração do ambiente e as evidências ficam em [MVP e autenticação](MVP.md).

**Atualização de 27 de novembro de 2026 · Entrega 1 local aprovada pelo fundador.** O restante deste documento preserva o diagnóstico e a proposta da Entrega 0. A decisão solicitada é iniciar a fundação visual local conforme o plano abaixo. A [especificação v1.0 arquivada](archive/MASTER_PROMPT.md) é a íntegra do documento definitivo. As [diretrizes de trabalho](../AGENTS.md) orientam os próximos agentes.

## Estado encontrado

| Objeto | Verificação | Resultado |
| --- | --- | --- |
| Área de trabalho | Inventário com arquivos ocultos e tentativa de `git status --short --branch` em `OneDrive/Desktop/Saints` | A pasta tinha zero entradas. O Git informou que ali e nos diretórios superiores não havia repositório. Histórico, branches e alterações não commitadas não são avaliáveis nessa pasta. |
| Aplicação | Busca de manifestos, lockfiles, configurações, fontes, assets, componentes, testes e CI | Nenhuma aplicação local para executar. Não há dependências declaradas, rotas, credenciais necessárias ou componentes locais identificados para reaproveitamento. |
| Projeto anterior | Busca por nome em locais de trabalho locais e consulta de leitura às instalações GitHub acessíveis | Nenhum projeto identificável como Saints pelo nome nos locais pesquisados. Outro nome ou endereço pode identificar trabalho anterior. Se aparecer, comparar antes de criar a base. |
| Ferramentas | Execução dos comandos de versão no PowerShell | Git 2.56.1.windows.1, Node.js 24.22.3 e pnpm 11.25.0. Estas são versões do ambiente da auditoria. As dependências da aplicação ainda serão escolhidas e fixadas. |
| Referência | Abertura do JPEG cujo nome corresponde ao especificado na seção 8 | Arquivo localizado em Downloads, com 2048 × 1155 px. Análise visual realizada sobre a imagem. O JPEG é material de referência para uso interno. |
| Segurança e serviços | Inventário local e consultas remotas de leitura | Sem código, endpoints ou regras de acesso locais para avaliar. Nenhuma variável de ambiente foi necessária. A segurança da futura aplicação permanece por testar. |

### Figma, Supabase e skills

| Recurso | Evidência e uso nesta auditoria |
| --- | --- |
| Figma | O conector abriu a sessão. O pedido de metadados retornou limite de chamadas do plano Starter. Páginas, componentes, variáveis e possíveis ativos anteriores permanecem sem verificação. A descrição do fundador sobre o arquivo continua como contexto histórico. [Arquivo do projeto](https://www.figma.com/design/LFB6XQAxFOHB5VSNyHr6OO) |
| Supabase | Skill consultada e conector verificado por listagem de projetos. A consulta não identificou um vínculo com Saints. A fundação visual funciona localmente, sem conexão a banco, chaves ou autenticação. |
| Template Creator | A skill instalada empacota referências suportadas como templates pessoais do Codex. A imagem fornecida é um JPEG de referência e a entrega pede um sistema de componentes web. O plano prevê componentes próprios no projeto. |
| Direção e motion | As skills `emil-design-eng` e `animation-performance` orientaram as decisões de feedback ao pressionar, transições de estado e custo de animação. `figma-use` e suas referências orientaram a consulta e o mapeamento proposto entre papéis de cor e variáveis. |
| Skills pedidas por nome | `design-system`, `frontend-design-direction`, `frontend-slides` e `backend-patterns` não foram localizadas nos caminhos indicados nem nas raízes pesquisadas. `skill-creator` está disponível e foi consultada para planejar instruções específicas e evitar duplicação. |
| Skills do projeto | A seção 6 prioriza `saints-design-system`, `saints-frontend`, `saints-architecture`, `saints-security` e `saints-testing`. O backlog prevê extrair regras reutilizáveis à medida que as respectivas decisões forem aprovadas e testadas. Nenhuma skill pessoal foi instalada nesta entrega. |

## Conciliação das instruções

| Tema | Decisão de escopo |
| --- | --- |
| Autorização inicial | O prompt anterior pede implementar a fundação logo após a auditoria. A seção 50 da v1.0 e a última instrução do fundador estabelecem a aprovação da Entrega 0 antes de começar a 1. |
| Identidade | A seção 11 da v1.0 define os valores e os papéis atuais da paleta. O JPEG indicado na seção 8 é a referência visual principal. Linear, Apple, Attio e as demais referências apoiam decisões específicas. |
| Ordem | A v1.0 reserva landing à entrega 2, autenticação à 3, dashboard à 4, CRM à 5, Saints AI à 6, operações demonstrativas à 7, planos e documentação pública à 8, e revisão global à 9. A qualidade também é verificada em cada entrega. |
| Ferramentas e escrita | A presença de um conector permite verificar sua disponibilidade. A autorização atual permite auditoria em leitura e documentação local. Edições remotas exigem autorização específica. |

## Direção visual proposta

No JPEG, o cabeçalho ocupa uma faixa rasa. O título e as duas ações compartilham o eixo central. As linhas finas ficam mais visíveis nas laterais e deixam o texto respirar. A concentração de cor e o triângulo na metade inferior dão profundidade sem competir com a leitura. Para a Saints, propomos manter esse ritmo e reservar o efeito luminoso à região do grafismo. O arquivo de referência chama-se `Discover the best AI app deployment tools in 2026 with our practical guide, helping developers launch, scale, and optimize AI applications efficiently.jpg`.

| Decisão | Aplicação proposta na Entrega 1 |
| --- | --- |
| Identidade | Usar “Saints” como assinatura tipográfica provisória e manter a proposta “Simplifique o trabalho. Multiplique o potencial.”. Se houver marca preexistente, incorporá-la após verificar sua origem. Explorar dois anéis de metal acetinado em planos distintos como motivo gráfico original. A composição final do hero pertence à Entrega 2. |
| Cor e material | Preto `#000000` nas composições de marca, fundo de aplicação `#08090B`, superfícies `#111214` e `#17181B`. Texto principal `#F5F5F5`. Ação primária clara, ação secundária escura e contorno de foco independente da borda decorativa. Cor semântica acompanhada por texto ou ícone. |
| Tipografia | Geist como família principal, fallback de sistema e Geist Mono restrita a dados técnicos. Títulos fluidos com `clamp()`, corpo legível e hierarquia por tamanho, peso e espaço. |
| Layout | Grid de 4, 8 e 12 colunas em celular, tablet e desktop. Conteúdo com largura máxima, margens fluidas e leitura confortável em telas ultrawide. Aplicar a escala de espaçamento de 4 a 128 px da seção 11. |
| Microinterações | Foco imediato pelo teclado, feedback curto ao pressionar e retorno do foco ao fechar diálogos. Avaliar 120–180 ms para transições com finalidade clara. Preferir opacidade e transformação. Com movimento reduzido, comunicar a mudança de estado imediatamente. |
| Imagem e performance | Começar com estudo estático do motivo em luz prata e grafite. Para a web, avaliar WebP/AVIF dimensionado e reservar o espaço da imagem no layout. O estudo dispensa runtime 3D na fundação proposta. |

### Resultado do teste de contraste

Foi executado um cálculo local em Node.js usando luminância relativa sRGB e a razão `(Lmais_clara + 0,05) / (Lmais_escura + 0,05)`. Os controles retornaram 21:1 para preto/branco e 1:1 para cores idênticas. A tabela mostra valores arredondados para leitura.

| Primeiro plano | Fundo `#08090B` | Superfície `#111214` | Decisão de uso |
| --- | ---: | ---: | --- |
| Texto principal `#F5F5F5` | 18,27:1 | 17,19:1 | Títulos e conteúdo |
| Texto secundário `#A3A3AA` | 7,95:1 | 7,48:1 | Legendas, ajuda, placeholders e rótulos de tamanho comum |
| Tom atenuado `#73737B` | 4,24:1 | 3,99:1 | Reservar para contextos que cumpram o limiar aplicável, como texto grande nessas duas superfícies |
| Borda `#292A2D` | 1,39:1 | 1,31:1 | Divisórias decorativas. Dar aos controles que dependam do contorno um token de maior contraste |
| Borda forte `#35363A` | 1,65:1 | 1,55:1 | Separação de superfícies. Validar o foco com token próprio |

O critério de revisão exige 4,5:1 para texto comum, 3:1 para texto grande e 3:1 para informação visual necessária à identificação de controles e estados contra cores adjacentes. O cálculo cobre pares opacos da especificação. Renderização, sobreposições, foco e navegação serão verificados em interfaces reais. [W3C — contraste de texto](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C — contraste não textual](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

## Arquitetura e estrutura propostas

Adotar o monólito modular previsto na v1.0. Para a primeira superfície local, a proposta é Next.js App Router, React, TypeScript estrito e Tailwind sobre propriedades CSS semânticas. Usar HTML nativo para controles simples e selecionar primitivas acessíveis de shadcn/ui ou Radix quando o comportamento justificar a dependência. Manter componentes de servidor por padrão e restringir JavaScript no cliente às interações que precisem de estado.

Esta é a estrutura mínima prevista após aprovação. Uma base anterior pode orientar ajustes.

```text
src/
  app/                 layout raiz e bancada local de componentes
  config/brand.ts      nome, proposta de valor e identidade
  styles/              tokens primitivos, semânticos e estilos globais
  components/
    ui/                controles e estados compartilhados
    layout/            contêiner, grid e composição responsiva
    graphics/          grafismos originais com uso aprovado
public/                fontes e imagens efetivamente utilizadas
tests/                 interação, acessibilidade e revisão responsiva
docs/DESIGN_SYSTEM.md   contrato visual e exemplos validados
```

Preparar apenas as pastas com uso concreto. Os futuros módulos de autenticação, organizações, CRM e automações ganham limites próprios nas respectivas entregas. A bancada usa estados locais e exemplos fictícios. A instalação futura deverá verificar compatibilidade entre Node, pnpm e versões das bibliotecas, registrar o lockfile e dispensar variáveis de ambiente para executar a fundação.

## Backlog da Entrega 1 para aprovação

| Ordem | Trabalho | Critério de aceite |
| --- | --- | --- |
| 1 | Verificar eventual fonte anterior indicada, estabelecer a base local e a configuração de marca | Subir a bancada em uma instalação limpa com comandos documentados. Preservar ativos compatíveis identificados. |
| 2 | Preparar tokens de cor, tipografia, espaçamento, raio, foco e movimento | A mesma escala alimenta componentes e documentação. Registrar pares aprovados de texto, foco e superfície com valores medidos. |
| 3 | Criar a primeira família de controles e feedback | Exercitar botão, botão de ícone, campo com rótulo/ajuda/erro, checkbox, badge de estado e diálogo. Documentar normal, hover, foco, pressionado, desabilitado, carregando, erro e sucesso onde cada estado fizer sentido. |
| 4 | Montar uma composição local para demonstrar controles, grafismo e adaptação do layout | Mostrar os mesmos componentes em celular, tablet e desktop. Testar envio local de uma amostra, estado de erro, abertura e fechamento de diálogo e retorno de foco. Componentes especializados de CRM e vendas entram com os respectivos fluxos. |
| 5 | Revisar qualidade e apresentar a fundação | Apresentar capturas, resultados e limitações, documentação do Design System e changelog. Comparar com o JPEG. Inventariar o Figma quando o acesso voltar. Eventual escrita depende de autorização específica. |

### Verificação prevista para aprovar a fundação

- Executar tipos, lint e build. Testar interações no navegador, checar erros de console e complementar a verificação automática de acessibilidade com teclado, foco e leitura de mensagens.
- Verificar 320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920 e 2560 px. Testar quebra de texto em português, overflow, toque, ampliação e movimento reduzido. Inspecionar Chrome, Edge, Firefox e Safari conforme a disponibilidade e identificar os navegadores efetivamente usados.
- Medir a primeira superfície renderizada em build de produção, registrando dispositivo, perfil de rede e condições da execução. As metas do prompt para páginas públicas são Lighthouse Performance ≥ 90, Acessibilidade ≥ 95 e SEO ≥ 95. LCP ≤ 2,5 s, INP ≤ 200 ms e CLS ≤ 0,1 são metas de campo no percentil 75 quando houver amostra suficiente.

## Situação para decisão

**Atendido nesta entrega.** Consolidação das duas fontes, inspeção local, verificação do ambiente, levantamento de skills e conectores, análise do JPEG original, teste de contraste e plano com critérios de aceite.

**Validação documental.** `Get-FileHash` confirmou a cópia idêntica do Master Prompt por SHA-256. O PowerShell validou os seis links internos das diretrizes, plano e changelog. Uma segunda leitura da tabela em Node.js recalculou seus dez valores de contraste e confirmou todos os valores publicados.

**Pendente.** Aprovação da direção visual, da arquitetura e do recorte de componentes. O inventário do Figma depende da disponibilidade de leitura. Se houver repositório ou marca sob outro nome, sua localização permite comparar o trabalho antes de implementar. O maior risco de retrabalho é criar uma segunda base sem essa comparação.

**Ainda sem superfície de teste.** Tipagem, lint, build, testes E2E, regressão visual, segurança da aplicação e medições de performance requerem uma implementação. Banco, RLS, autenticação, SEO público e recursos comerciais têm entregas próprias. A Entrega 0 pode ser revisada abrindo os documentos Markdown locais.

**Decisão solicitada.** Aprovar a Entrega 1 local com a direção monocromática, a exploração dos anéis e a bancada de componentes descrita acima, ou indicar ajustes. Essa aprovação abrange a fundação local. Edição de arquivo remoto ou início da landing page requerem decisão própria.
