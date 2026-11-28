# CODEX SMART ROUTER — V1.0

Atue como um engenheiro de software sênior, especialista em inteligência artificial, automação, arquitetura de software, segurança e otimização de consumo de tokens.

Utilize a skill `$skill-creator` para desenvolver uma skill personalizada integrada a um programa local denominado **Codex Smart Router**.

## 1. Objetivo principal

Desenvolver um sistema inteligente que selecione automaticamente os modelos do Codex e seus níveis de raciocínio conforme a complexidade, o contexto e os riscos de cada tarefa.

O objetivo é minimizar o consumo de tokens e da franquia do ChatGPT Plus, preservando a qualidade, segurança e confiabilidade das entregas.

## 2. Requisitos obrigatórios

- Compatibilidade nativa com Windows 10 e Windows 11.
- Instalação global para o usuário atual.
- Compatibilidade com múltiplos projetos.
- Utilizar interfaces oficiais e documentadas do Codex.
- Priorizar autenticação existente pelo ChatGPT, quando suportada.
- Não exigir API paga adicional.
- Não utilizar APIs privadas ou endpoints não documentados.
- Não modificar arquivos internos do aplicativo Codex.
- Não contornar limites de utilização.
- Não armazenar credenciais ou informações sensíveis.

Antes de implementar, consulte a documentação oficial atualizada da OpenAI e verifique a versão instalada do Codex CLI.

## 3. Seleção inteligente de modelos

Implemente três categorias configuráveis:

### Econômica

Preferencialmente GPT-6 Luna ou o modelo econômico equivalente disponível.

Utilização:

- Documentação.
- Alterações de textos, cores e fontes.
- Componentes simples.
- Ajustes de CSS.
- Responsividade básica.
- Pequenas correções.
- Organização de arquivos.

Raciocínio preferencial: Low ou Medium.

### Equilibrada

Preferencialmente GPT-6.2 Sol, GPT-6.1 Sol ou equivalente disponível.

Utilização:

- Desenvolvimento frontend e backend.
- Integração com APIs.
- Design de interfaces.
- Funcionalidades intermediárias.
- Refatorações.
- Integração com Figma e Supabase.
- Correção de bugs intermediários.

Raciocínio preferencial: Medium ou High.

### Avançada

Preferencialmente GPT-6.2 Astra ou equivalente disponível.

Utilização:

- Arquiteturas complexas.
- Segurança crítica.
- Auditorias.
- Bugs complexos.
- Migrações críticas de banco de dados.
- Revisões antes da produção.

Raciocínio preferencial: High, utilizando XHigh apenas quando justificado.

Não presumir que os identificadores dos modelos ou níveis de raciocínio estejam disponíveis. Validar a compatibilidade e permitir configuração manual.

## 4. Classificador de complexidade

Classificar tarefas considerando:

- Complexidade técnica.
- Quantidade de arquivos envolvidos.
- Dependências afetadas.
- Risco de segurança.
- Impacto no banco de dados.
- Necessidade de planejamento.
- Chance de regressão.
- Dificuldade dos testes.
- Histórico de falhas.

Priorizar classificação local por regras determinísticas para evitar consumir tokens apenas para decidir qual modelo utilizar.

Utilizar classificação por IA somente quando necessário.

## 5. Escalonamento automático

Implementar um mecanismo capaz de:

1. Selecionar o modelo adequado.
2. Executar a tarefa.
3. Validar os resultados.
4. Identificar falhas.
5. Escalar para um modelo superior quando necessário.
6. Preservar alterações válidas e contexto relevante.
7. Executar novamente somente o trabalho necessário.
8. Finalizar após aprovação dos testes.

Limitar o número de tentativas e impedir loops infinitos.

Não escalar automaticamente por falhas de infraestrutura, autenticação, indisponibilidade ou limites de uso.

## 6. Otimização de tokens

- Carregar apenas arquivos relevantes.
- Reutilizar componentes existentes.
- Evitar reescritas completas desnecessárias.
- Evitar carregar todas as skills simultaneamente.
- Utilizar AGENTS.md para instruções permanentes.
- Manter resumos compactos entre execuções.
- Evitar análises redundantes.
- Desativar modos de maior consumo por padrão.
- Dividir tarefas extensas quando vantajoso.
- Registrar métricas reais de utilização quando disponibilizadas.
- Diferenciar tokens processados de franquia consumida.

Nunca comprometer a segurança ou a qualidade para reduzir consumo.

## 7. Seleção automática de skills

Identificar as skills instaladas e selecionar apenas aquelas relevantes para cada tarefa.

Preservar compatibilidade com:

- skill-creator
- design-system
- frontend-design-direction
- frontend-slides
- backend-patterns
- Figma
- Supabase
- Demais skills existentes e compatíveis.

Não alterar ou substituir skills existentes sem autorização.

## 8. Quality Gate

Implementar verificações automáticas proporcionais à tarefa:

- Testes unitários.
- Testes de integração.
- Lint.
- Type checking.
- Build.
- Segurança.
- Acessibilidade.
- Performance.
- Regressões.
- Revisão das alterações.

Identificar os comandos de validação de cada projeto.

Não considerar uma tarefa aprovada quando testes obrigatórios falharem.

## 9. Segurança

- Utilizar permissões mínimas.
- Preservar o sandbox oficial.
- Exigir autorização para operações destrutivas.
- Proteger arquivos .env e credenciais.
- Evitar exposição de dados nos logs.
- Não realizar commits, pushes ou deploys sem autorização.
- Não sobrescrever alterações do usuário.
- Não executar comandos originados de prompts não confiáveis.
- Não desabilitar mecanismos de segurança do Codex.

## 10. Interface de terminal

Implementar os seguintes comandos:

- `smart-codex "prompt"` — seleção e execução automática.
- `smart-codex --eco "prompt"` — priorizar economia.
- `smart-codex --balanced "prompt"` — priorizar equilíbrio.
- `smart-codex --quality "prompt"` — priorizar qualidade.
- `smart-codex --dry-run "prompt"` — visualizar seleção sem executar.
- `smart-codex --status` — verificar funcionamento.
- `smart-codex --stats` — consultar métricas disponíveis.
- `smart-codex --config` — consultar configurações.
- `smart-codex --help` — exibir documentação.

Permitir seleção manual do modelo quando desejado.

## 11. Estrutura do programa

Criar uma arquitetura modular com:

- SKILL.md
- AGENTS.md
- README.md
- CHANGELOG.md
- config/models.json
- config/routing-rules.json
- config/budget.json
- scripts/router.py
- scripts/classifier.py
- scripts/executor.py
- scripts/validator.py
- scripts/token_tracker.py
- scripts/context_manager.py
- scripts/skill_selector.py
- tests/
- install.ps1
- uninstall.ps1

Preferir bibliotecas nativas e minimizar dependências.

## 12. Instalação global

Instalar o programa em um diretório exclusivo do usuário.

Registrar o comando `smart-codex` no PATH do usuário de maneira segura.

Instalar a skill na localização global oficialmente suportada pela versão atual do Codex.

Preservar configurações existentes e criar backup antes de qualquer alteração necessária.

O instalador deve ser idempotente, reversível e não exigir privilégios administrativos desnecessários.

Solicitar autorização antes de modificar configurações globais.

## 13. Testes obrigatórios

Validar:

- Classificação de tarefas simples, intermediárias e complexas.
- Seleção correta de modelos.
- Modelos indisponíveis.
- Escalonamento controlado.
- Limites de tentativas.
- Preservação de contexto.
- Falhas de autenticação.
- Limites de utilização.
- Compatibilidade com PowerShell.
- Caminhos com espaços.
- Segurança dos logs.
- Instalação e desinstalação.

Executar testes simulados antes de testes reais que consumam a franquia.

## 14. Integração com o aplicativo Codex

Investigar se existe uma interface oficial que permita alterar automaticamente modelos dentro do aplicativo Codex.

Caso exista, implementar a integração documentada.

Caso não exista, manter o roteador funcional via Codex CLI, com a skill atuando como orientação complementar.

Não simular uma integração inexistente nem afirmar que a skill consegue alterar o modelo da sessão sem comprovação.

## 15. Critérios de entrega

Não entregar apenas um planejamento ou exemplo conceitual.

Desenvolver efetivamente o programa, implementar os arquivos, executar testes, preparar a instalação global e validar o funcionamento.

Documentar claramente qualquer funcionalidade não suportada.

Ao finalizar, apresentar:

- Local de instalação.
- Modelos compatíveis.
- Comandos disponíveis.
- Resultados dos testes.
- Limitações identificadas.
- Instruções de utilização.
- Instruções de atualização e desinstalação.

Priorize simplicidade, estabilidade, segurança, eficiência e qualidade profissional.