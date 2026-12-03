# Auditoria da Saints · Etapas 01–05

## Inventário inicial

Base publicada em `Saints777675/Saints` no commit `f046811`. O checkout de trabalho continha ajustes de proposta e CSP. A preparação anterior dos projetos da IA estava no commit local `db8e391`. A branch `codex/saints-acesso-proposta` reúne essas alterações. O checkout do Desktop tinha diferenças de finais de linha nas skills. A instalação executada pela tarefa do Windows era anterior ao checkout.

O Next.js 16.4.6 e React 19 ficam em `src/`. O FastAPI fica em `backend/app/`, usa Python 3.12 e dependências travadas com uv. O navegador usa o Next.js para sessão, CRM e APIs. O Next.js valida sessão e organização no Supabase. O backend de loopback verifica a sessão novamente e transmite contexto limitado ao provedor. O Supabase guarda dados do CRM e a migração da IA define tabelas por conta. A integração Stripe disponível é o catálogo de teste documentado, sem dependência em runtime.

## Achados

| ID e severidade | Evidência e impacto | Correção ou dependência | Estado |
| --- | --- | --- | --- |
| S-01 · P1 | Uma credencial de IA usada na instalação anterior foi compartilhada em conversa. O provedor poderia aceitar uso fora da Saints enquanto ela estiver ativa. | Rotação no projeto do provedor e teste com a credencial substituta. | BLOQUEADO por acesso à credencial substituta ou ao projeto. |
| S-02 · P1 | `scripts/smoke-preview.mjs` detectou falta de CSP de scripts na compilação antiga executada na porta 3000. | Compilação de `src/proxy.ts` a partir da branch atual. O teste exige nonce em landing, login e entrada do workspace. | Verificado na compilação atual. |
| S-03 · P2 | Em `OfferComposer.tsx`, trocar o seletor preservava a prévia do pedido anterior. Uma edição depois da confirmação mantinha o aceite ativo. | Reiniciar o rascunho ao mudar de pedido e exigir confirmação após edição. | Corrigido. Teste em `tests/auth/flows.spec.ts`. |
| S-04 · P2 | O Auth hospedado retornou cadastro em funcionamento com confirmação, Google e GitHub desativados. | Configurar os provedores e testar callback, recuperação e vínculo de identidades em homologação. | BLOQUEADO para login social real. |
| S-05 · P2 | `backend/app/chat.py` contava requisições por minuto e dia. O uso acumulado entre dias ficava sem limite próprio no processo. | Janela móvel de 30 dias por conta e por processo. | Corrigido localmente. Persistência e orçamento compartilhado entre processos seguem pendentes. |
| S-06 · P2 | O projeto hospedado tem 8 tabelas públicas com RLS e ainda aguarda as migrations de histórico de IA, índices de retornos e projetos. | Aplicação em ambiente autorizado com plano de recuperação. | BLOQUEADO para validar persistência remota da IA. |

O checkout compila e as auditorias de dependências e segredos estão registradas no [relatório de implementação](IMPLEMENTATION_REPORT.md). Repositório, credenciais, dependências e dados têm ciclos de sincronização próprios. [Sincronização](../DEVICE_SYNC.md)

## Limites de confiança

| Superfície | Ameaça | Controle e verificação |
| --- | --- | --- |
| Navegador → Next.js | Sessão forjada, requisição de outra origem, script injetado e redirecionamento externo | Sessão Supabase, cookies protegidos, validação de origem e destinos, nonce por resposta. Suítes de auth e smoke HTTPS. |
| Next.js → Supabase | Leitura ou escrita a partir de um identificador de outra organização | Validação de associação, filtros compostos e RLS. Suítes PostgreSQL com contas distintas e visitante. |
| Next.js → FastAPI | Chamadas diretas, alteração de identidade e consulta de conversas alheias | Serviço em loopback, segredo de gateway, validação independente de JWT e leitura por proprietário. |
| FastAPI → provedor | Envio de dado privado, comandos vindos do contexto e uso excessivo | Filtro de indicadores de dados privados, contexto limitado, cotas, timeout e manifesto de modelo no servidor. Ações do CRM têm seleção e confirmação no app. O filtro heurístico tem cobertura parcial. |
| Git, logs, arquivos e bundles | Chaves, dados privados e material de sessões expostos | Configuração externa ao Git, Gitleaks no histórico e nos bundles, mensagens genéricas de erro e logs de metadados. O app atual aceita texto no chat. Uploads exigiriam revisão dedicada. |

O serviço de chat da prévia fica desligado. Antes de habilitar acesso público ao provedor, valide elegibilidade, tratamento de dados e a jurisdição dos usuários. Os termos da modalidade gratuita descrevem uso de conteúdo para aprimoramento e possível revisão humana. Para avaliações, use apenas exemplos fictícios. [Termos do provedor](https://aistudio.google.com/docs/terms)
