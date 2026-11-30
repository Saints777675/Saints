# Segurança da Saints

Use um canal privado com o responsável pelo projeto para relatar um incidente. Inclua o ambiente, o impacto percebido e passos de diagnóstico sem reproduzir segredos, tokens ou dados de clientes. Mantenha a investigação restrita a ambientes autorizados.

Se uma credencial aparecer em texto compartilhado, logs ou Git, revogue-a no provedor, substitua seu valor no ambiente do servidor e reinicie o serviço afetado. Preserve evidência suficiente para apurar a exposição. A remoção do arquivo da versão atual não revoga a credencial.

A Saints IA usa um servidor de loopback, cookies privados da aplicação, validação de sessão no FastAPI e RLS para o histórico. O Gemini recebe somente a mensagem autorizada, o contexto recente quando habilitado e totais agregados da agenda quando selecionados. Segredos ficam em arquivos locais ignorados, com acesso restrito por usuário. [Guia da Saints IA](docs/SAINTS_AI.md)
