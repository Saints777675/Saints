# Controles da Etapa 06.1

A busca usa `SECURITY INVOKER` nas tabelas do CRM, parâmetros tipados, resultados paginados e checagem de origem no endpoint. Preferências e notificações exigem titularidade e associação vigente. O novo trigger recebe somente eventos inscritos pelo fluxo autorizado de retornos. Marcar leitura altera apenas `read_at`. O rate limiting da aplicação é por processo na prévia e não substitui as políticas do banco.

O procedimento de incidentes e credenciais fica na [política de segurança](../SECURITY.md). Retenção, homologação e as verificações locais constam no [relatório 06.1](stages/STAGE_06_01_REPORT.md).
