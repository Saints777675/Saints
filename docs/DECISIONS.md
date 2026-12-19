# Decisões arquiteturais da Etapa 06.1

## Posicionamento da Saints para Estética Automotiva

A página inicial pública mantém a apresentação original da Saints e os botões **Entrar** e **Criar conta**. O menu **Soluções** aponta para a página explicativa de Estética Automotiva. A área logada oferece somente o painel do estúdio. Cadastros novos recebem o segmento automaticamente e organizações existentes conservam seus dados e vínculos. A equipe Saints mantém a ativação de espaços legados e as métricas do piloto.

| Decisão | Motivação e consequência |
| --- | --- |
| Organização ativa em URL e cookie validado | Links diretos mantêm contexto. O servidor confere cada seleção. A troca explícita persiste a preferência sem mudar os papéis. |
| Busca invocadora no PostgreSQL | A busca normaliza acentos, usa correspondência parcial e desempate por identificador. As relações são limitadas à organização e submetidas às políticas existentes. O termo vai no corpo JSON e os resultados são privados. |
| Eventos transacionais de retorno | As notificações individuais reaproveitam eventos existentes, com chave de deduplicação e persistência. Categorias futuras passam a existir com seus próprios eventos de negócio. |
| Revisão e idempotência | Preferências usam revisão para evitar sobrescrita concorrente. Novos orçamentos recebem identificador de criação quando a migration está disponível. Mudanças nos pedidos preservam o controle de revisão existente. |
| Admissão da IA antes da fila | Uma conta tem limite próprio de resultados, e a cota é verificada antes da alocação compartilhada. A conclusão e o cancelamento liberam a capacidade ativa. |
