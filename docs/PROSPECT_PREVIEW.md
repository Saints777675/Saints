# Captação e reputação · Prévia privada do prospect

O item 1 foi implementado localmente na branch `fase1/previa-prospect`, a partir de `main` em `71727ac`. A implementação local foi iniciada com o piloto em aparelho físico ainda pendente.

## Uso e dados

Na ficha de um lead, abra **Criar prévia da empresa**, cole um link de perfil do Instagram ou de local no Google Maps e crie o rascunho. Preencha ou ajuste os quatro campos, confirme a revisão e abra a prévia autenticada. A ficha também permite indicar que a demonstração avançou para um piloto ou excluir a prévia com seus dados importados. O lead e a evidência de presença digital já registrada em `commercial_leads` são preservados.

O contrato e o painel ficam em `src/features/commercial`. O módulo `src/server/modules/crm/prospect-previews.ts` valida o link, o escopo e a operação. A migration `20261215143000_commercial_prospect_previews.sql` protege o vínculo composto, a origem dos campos, a revisão e a exclusão. Membros podem abrir a versão revisada. Proprietários, administradores e membros com edição revisam ou removem a prévia. O rascunho fica disponível aos editores. O conteúdo permanece privado, sem cache e sem indexação.

### Importação e finalidade

- A importação vem desligada. Com app e Supabase em loopback, `SAINTS_PROSPECT_IMPORT=simulated` usa dados fictícios. A gravação simulada exige a chave do Supabase local em `SAINTS_PROSPECT_SIMULATOR_SERVICE_KEY`, mantida no servidor. O teste automatizado usa um valor fictício. Sem essa chave, ou no modo `simulated-unavailable`, fica disponível o preenchimento manual. O link é validado e normalizado no servidor sem consultar o endereço fornecido.
- A finalidade atual é preparar uma demonstração privada com informações do negócio autorizadas pelo operador, ou dados inteiramente fictícios no simulador. A origem é registrada por campo. Um campo alterado passa a ser digitado. Campos ausentes ficam identificados na prévia. Excluir remove a linha e os dados desta demonstração.
- Para o **Instagram**, a opção a avaliar é a API oficial do Instagram da Meta com credencial de uma conta profissional autorizada. Confirmar permissões, revisão do app, disponibilidade de campos para o perfil indicado, finalidade, retenção e exclusão. A leitura permitida de uma conta profissional não garante acesso a qualquer link, endereço, horário ou serviço. [Documentação da Meta](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api?entity=request-23987686-ab559ffb-8e2c-4b0a-b43a-5737b6d2f672) · [Requisitos de uso de dados](https://developers.facebook.com/docs/resp-plat-initiatives/individual-processes/data-handling-questions/faqs/)
- Para o **Google Maps**, a opção a avaliar é a Places API (New) com Place ID e máscara mínima. Conferir regras de armazenamento, atribuição, finalidade e cobrança antes de autorizar. A API oferece campos como nome, endereço e horários. As restrições de armazenamento precisam ser resolvidas antes de usar campos da API numa prévia persistida. [Place Details](https://developers.google.com/maps/documentation/places/web-service/place-details) · [Políticas da Places API](https://developers.google.com/maps/documentation/places/web-service/policies)

### Consulta de preparo

O tempo, em segundos, mede do rascunho gravado à confirmação da revisão. O modo é importado quando pelo menos um campo consultado permaneceu na revisão. Os números da simulação servem para testar a coleta. A contagem de pilotos não mede efeito no fechamento.

```sql
select mode, count(*) as revisadas,
       round(avg(preparation_seconds), 1) as media_segundos,
       count(*) filter (where advanced_to_pilot) as indicadas_para_piloto
from public.commercial_prospect_previews
where organization_id = $1 and status = 'reviewed'
group by mode;
```

## Verificação da entrega

| Comando | Resultado local |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | Aprovados. |
| `pnpm test:unit` | 25 testes aprovados, incluindo validação dos links e do contrato de revisão. |
| `pnpm test:db` | Quatro testes aprovados, incluindo o cenário de RLS, revisão, métricas e exclusão entre duas organizações. |
| `pnpm test:auth commercial.spec.ts essential.spec.ts prospect-preview.spec.ts` | Oito testes aprovados com a importação desligada. |
| `pnpm test:auth prospect-preview.spec.ts` com `simulated` e com `simulated-unavailable` | Três testes aprovados em cada modo. |

Os fluxos autenticados usam um simulador Supabase em loopback. O Chromium verificou teclado, foco, rótulos acessíveis, ausência de rolagem lateral e análise com axe em 390, 768 e 1440 px. O PostgreSQL embarcado confirmou o isolamento, a recusa de metadados de importação pela sessão comum e o bloqueio de criação para lead arquivado. A avaliação manual com leitor de tela, a homologação hospedada e a importação real continuam pendentes.
