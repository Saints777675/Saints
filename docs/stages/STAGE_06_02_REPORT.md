# Etapa 06.2 · Ecossistema comercial

Base `663b836` (Etapa 06.1), protocolo Intelligent Commercial Ecosystem 1.0 com os Masters V2.0 e V2.1. A referência da Etapa 05 é o [relatório da Saints IA](../ai/AI_IMPLEMENTATION_REPORT.md). O gate de workspace da 06.1 foi verificado no navegador e no banco local.

| Fluxo | Implementação |
| --- | --- |
| Workspace | Escopo ativo conferido no servidor. Command pesquisa registros comerciais e permite criar leads. O sino reúne notificações do CRM e retornos pendentes atribuídos à conta. |
| Clientes e CRM | Empresas e contatos canônicos, múltiplos contatos por empresa, cadastro rápido e perfil com negócios, documentos, próximos compromissos e histórico. Funis reutilizam `crm_configurations` e pedidos de `crm_opportunities`. Etapas, responsáveis, motivos de perda, tags e campos de texto definidos no funil. Etapas e campos em uso devem ser desocupados antes de remoção ou renomeação. |
| Visualizações | Kanban, tabela, lista, agrupamentos, filtros, colunas personalizáveis, visualizações salvas e operações em lote com confirmação. Movimentação via arraste e seleção de etapa pelo teclado. |
| Leads e prospecção | Cadastro, listas, segmentos, origem, status, tags, presença digital com fonte e data, score com critérios e pesos explícitos, retorno e registro de resposta. Pesquisa externa depende de integração autorizada. A forma manual registra o que a fonte reportou, inclusive quando o resultado é inconclusivo. |
| CSV | Mapeamento, prévia, erros por linha e confirmação. Limite de 100 linhas e 128 KiB por importação, duplicatas preservam os dados existentes. Exportação dos filtros até 1.000 linhas com autorização, contagem explícita e proteção contra fórmulas. |
| Documentos | Proposta, orçamento, relatório, modelo de contrato e documento comercial. Seis modelos iniciais, modelos do workspace, dados do CRM, valores em centavos, desconto, validade e identidade empresarial com logotipo raster. Prévia, revisões, aprovação e download PDF com texto selecionável em caracteres latinos. Contratos são modelos sujeitos à revisão jurídica. |
| Conversão | Lead → negociação → proposta → aprovação → cliente. Gravações transacionais com revisão, chaves de reenvio, preservação de histórico e vínculo com o contato. A aprovação registra a versão, fecha a negociação e promove o contato a cliente. |
| Saints IA | Builder estruturado com revisão e confirmação, usando o gateway existente quando configurado ou modelos locais identificados. Ferramentas tipadas consultam registros autorizados, resumem, sugerem qualificação/retorno e abrem o editor de propostas. A interface aciona as ferramentas diretamente. Tags, templates e lembretes propostos pelo Builder aparecem como recomendações. |

## Segurança e escala

- **P1 · Retenção.** A exclusão de funil pelo caminho legado podia remover documentos por cascata. O banco protege funis vinculados a registros comerciais. A remoção autorizada da organização continua respeitando o ciclo de vida dos seus dados.
- **P2 · Concorrência e isolamento.** RLS, chaves compostas por organização, confirmação na aplicação e verificação de papel nas operações privilegiadas. Reuso de uma chave de documento com conteúdo diferente retorna conflito. Versões gravadas são imutáveis. O banco preserva a configuração em uso.
- **P2 · Privacidade.** A consulta envia filtros no corpo, com resposta privada. CSV neutraliza fórmulas. O editor escapa texto e verifica formato e dimensões do logotipo. O Builder externo recebe descrição limitada e consentida e não recupera agenda, CRM ou contatos. A revisão estática não identificou P0.
- **P3 · Desempenho.** Paginação de 25 registros com ordenação estável e índices comerciais. Cada grupo de retornos é paginado separadamente no fuso do workspace. Duas páginas de 25 registros numa base de 2.002 leads fictícios levaram 14 ms em uma medição do PostgreSQL embarcado. Limites de API são locais ao processo. Medições de produção e cotas distribuídas dependem de homologação.

## Validação e ambiente

- Neste ambiente passaram 52 cenários públicos nos quatro motores de navegador, 13 testes de autenticação e workspace no build de teste, 21 testes de unidade, três suítes PostgreSQL e 20 testes Python. A análise de dependências de produção e o Bandit não reportaram alertas.
- Lint, tipagem, build, testes de unidade, suites PostgreSQL e Python fazem parte do gate. O cenário de agência usa as telas compiladas, autenticação simulada e respostas controladas na API comercial. Verifica cadastro, conversão, etapa pelo teclado, prévia, aprovação, PDF e cliente a 390, 768 e 1440 px. O PGlite aplica as migrations reais e valida gravações, versões, idempotência, revisões e isolamento com dois workspaces, proprietário, viewer e anônimo.
- A migration `20261204153000_commercial_ecosystem.sql` foi testada localmente. A consulta de 4 de dezembro ao Supabase hospedado confirmou seis migrations até `20261128153000`. A publicação depende da sequência anterior ainda pendente e de autorização específica. A prévia pública restaurada serve a versão 06.1. A página inicial da 06.2 foi aberta no loopback, e as telas comerciais foram registradas no teste autorizado com dados fictícios.
- Prospecção externa, envio de mensagens, compartilhamento público de documentos, assinatura eletrônica, pagamentos e ligações operacionais com Projects e Finance ficam pendentes até existir integração autorizada. Os testes de provedor usam transporte simulado. Aparelhos físicos e produção ainda não foram exercitados nesta etapa. A 06.3 fica para uma execução própria.

## Skills e subagentes

As skills Saints de arquitetura, frontend, design system, segurança e testes orientaram o trabalho no repositório. Supabase, `security-best-practices` e `security-threat-model` orientaram privilégios, escopo e retenção. Playwright orientou a validação. As orientações de OpenAI Agents e Vercel Build Agents foram aplicadas a contratos, limites e confirmações, preservando Next.js e FastAPI. `check-skills`, `skill-installer` e `skill-creator` serviram para avaliar extensões. Os aliases de backend e design do protocolo têm cobertura nas skills Saints existentes. Como as regras de CRM já estão nos contratos e neste relatório, uma nova skill duplicaria essas regras. Subagentes contribuíram com IA, documentos e leads, testes de navegador e revisão de segurança. O Smart Router indicou `gpt-6.2-astra/high` em simulação para o escopo, sem trocar o modelo da sessão.

## Revisão de 5 de dezembro de 2026

Base da revisão `d3eba9d` na branch `codex/stage-06-02-commercial`. A cópia de trabalho do Desktop tem alterações locais anteriores e foi preservada.

- Consultas comerciais mantêm as listas paginadas e procuram pelo ID exato os vínculos selecionados, sempre dentro da organização autenticada. Respostas são privadas e não armazenáveis. Foram verificados registros além das primeiras 100 opções, vínculos existentes com contatos arquivados e a recusa de vínculos indisponíveis ou incompatíveis.
- Formulários preservam o rascunho quando a mesma consulta encontra uma falha de rede. A troca de consulta ou workspace descarta a resposta antiga. A troca de modelo preserva título, emissor e valor já preenchidos. Mudanças nas ações em lote invalidam a confirmação anterior.
- Propostas e orçamentos exigem escopo, itens, condições e validade. A migration incremental `20261205165000_commercial_proposal_validation.sql` valida o registro e a aprovação de versões legadas e impede a promoção de um contato arquivado. O evento registra negociação, pessoa, ação e data. A versão aprovada fica no documento.
- O Builder da Saints IA valida a resposta estruturada antes de mostrar a prévia, mantém a permissão de processamento vinculada à descrição e aplica o limite de tempo à reserva e à geração.
- Passaram lint, tipagem, build, 52 cenários públicos em Chrome, Edge, Firefox e WebKit, 14 cenários de autenticação e workspace, 4 cenários da Saints IA com respostas simuladas, 21 testes de unidade, 3 suítes do banco e 22 testes Python. O percurso comercial foi conferido em larguras emuladas de 390, 768 e 1440 px, incluindo navegação por teclado. Ruff, Bandit e as auditorias de dependências de produção não reportaram alertas.
- A validação rodou localmente. A homologação do Supabase, a inferência real na Saints IA e a validação em aparelhos físicos continuam pendentes. Nenhuma migration remota nem deploy foi executado nesta revisão. A apresentação para compartilhamento usa dados fictícios.
