# Skills utilizadas nas etapas 01–05

A [Etapa comercial 06.2](stages/STAGE_06_02_REPORT.md#skills-e-subagentes) registra as skills e a divisão de trabalho que foram utilizadas.

| Skill | Origem e versão | Etapas e evidência | Dependências |
| --- | --- | --- | --- |
| `saints-architecture` | Repositório, `.agents/skills/saints-architecture/SKILL.md` | 01 a 05. Inventário, revisão dos limites entre Next.js, FastAPI e Supabase e reaproveitamento do contrato existente. | Documentação de arquitetura e Git. |
| `saints-security` | Repositório, `.agents/skills/saints-security/SKILL.md` | 01, 03, 04 e 05. Sessão, RLS, política de scripts e bloqueio de rotas privadas. | Supabase simulado e PostgreSQL embarcado. |
| `saints-testing` | Repositório, `.agents/skills/saints-testing/SKILL.md` | 01 a 05. Execução das verificações de código, banco e navegador com estados registrados. | Node.js, pnpm, Playwright e Python. |
| `saints-frontend` | Repositório, `.agents/skills/saints-frontend/SKILL.md` | 01 e 05. Revisão dos estados de proposta e preservação da interface. | Componentes compartilhados do Next.js e testes de navegador. |

As quatro skills acompanham o commit do repositório em ambos os aparelhos. As ferramentas travadas e a documentação já cobrem o trabalho executado. O catálogo foi consultado para reaproveitar os recursos disponíveis. Nenhuma instalação adicional foi necessária.

## Etapa 06 · Planejamento

- Reutilizadas `saints-architecture`, `saints-frontend`, `saints-design-system`, `saints-security` e `saints-testing` da base `d7b71f7`. Cobrem o desenho modular, UX, componentes, autorização e aceite. As cinco especializações propostas duplicariam essas responsabilidades no escopo presente. Reavalie um guia comercial depois de validar um fluxo repetível.
- `apple-design`, `animate` e `animation-performance` informaram feedback, resposta imediata do Command, movimento reduzido e medição. O conector Figma foi consultado em leitura. `figma-generate-design` e `figma-shaders` descrevem fluxos de criação que dependem de escopo específico posterior.
- `security-scan` e `review-security` orientaram o exame de código e a revisão independente do gateway, autorização e disponibilidade da resposta progressiva. Gitleaks e as verificações locais são recursos distintos da revisão manual.
- As skills de Base44 e Higgsfield foram avaliadas quanto ao escopo. A arquitetura inspecionada usa Next.js e FastAPI, com planejamento no repositório existente. Os fluxos de edição e publicação dessas plataformas ficam fora desta etapa.
- `artifact-template-system-design` e `artifact-template-analytics-dashboard` foram usados nos arquivos de apoio em Downloads. O DOCX adapta a arquitetura proposta, e o XLSX mantém o modelo e seus dados fictícios identificados. A renderização visual da planilha e a validação estrutural dos dois arquivos foram realizadas. O renderizador do DOCX exigia LibreOffice, ausente no ambiente.
- Os nomes desejados foram verificados nas raízes globais e locais. As especializações de arquitetura, Python, FastAPI, frontend, produto, UX, acessibilidade, PostgreSQL, segurança, Playwright, desempenho e CI foram cobertas pelas skills locais, pelo conector Supabase disponível, pela revisão de segurança e pelos procedimentos consultados no projeto. `skill-installer` e `skill-creator` são capacidades de gestão existentes no catálogo do host. O catálogo oficial foi consultado e nenhuma instalação ou criação foi necessária. [Catálogo da OpenAI](https://github.com/openai/skills)

## Etapa 06.1 · Fundação da experiência

- Aplicadas as cinco skills locais da Saints, `supabase:supabase`, `review-security`, `emil-design-eng`, `apple-design`, `animate` e `animation-performance`. A paleta usa `dialog` nativo sem transição de abertura. O gesto principal é um atalho frequente, com foco imediato e sem dependência adicional.
- O plano conserva o gateway, o FastAPI e o SDK Gemini existentes. Os fluxos de criar agentes em outros provedores, hospedagem Base44, Higgsfield ou Lovable e geração de shaders dependem de um entregável próprio. O Figma segue como referência de Design System consultada no plano mestre.
- O `skill-installer` recebeu pedidos explícitos para `create-plan` e `gh-address-comments`. A origem e a revisão de cada pacote foram verificadas. `check-skills` pede uma sessão limpa para uma auditoria completa de skills já descobertas pelo host.
- Downloads oficiais solicitados nesta sessão. `create-plan` usa o último commit oficial que contém a pasta experimental, `a511969`. `gh-address-comments`, `figma-create-design-system-rules` e `security-best-practices` usam `49f948f`. Foram consultadas as orientações de segurança de Next.js para manter autenticação na API e minimizar dados comerciais na URL. Uma nova sessão do Codex carrega as skills instaladas.
