# Controles da experiência e do CRM

A [Etapa 06.2](stages/STAGE_06_02_REPORT.md#segurança-e-escala) acrescenta RLS de documentos e registros comerciais, escopo explícito nas relações e operações transacionais de conversão, aprovação e revisão. CSV e PDF usam exportação autenticada e dados do próprio workspace. A homologação remota é um marco separado.

A busca usa `SECURITY INVOKER` nas tabelas do CRM, parâmetros tipados, resultados paginados e checagem de origem no endpoint. Preferências e notificações exigem titularidade e associação vigente. O novo trigger recebe somente eventos inscritos pelo fluxo autorizado de retornos. Marcar leitura altera apenas `read_at`. O rate limiting da aplicação é por processo na prévia e não substitui as políticas do banco.

O procedimento de incidentes e credenciais fica na [política de segurança](../SECURITY.md). Retenção, homologação e as verificações locais constam no [relatório 06.1](archive/STAGE_06_01_REPORT.md).
