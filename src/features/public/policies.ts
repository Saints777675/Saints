export const policies={
 terms:{title:"Termos de Uso",sections:[
  ["Escopo","A Saints oferece uma demonstração da plataforma e, em ambientes configurados, acesso a um workspace. Os módulos operacionais usam exemplos fictícios."],
  ["Contas e uso permitido","Use credenciais próprias e mantenha-as protegidas. Respeite direitos de terceiros e use a plataforma de acordo com a legislação aplicável. O acesso pode ser suspenso em caso de uso indevido."],
  ["Conteúdo, disponibilidade e encerramento","A propriedade intelectual permanece com seus titulares. Recursos em desenvolvimento podem mudar ou ficar indisponíveis. O processo de encerramento de conta e os canais oficiais serão detalhados antes do lançamento comercial."],
  ["Assinaturas","Os preços apresentados são ilustrativos. A contratação depende de condições futuras publicadas antes da abertura de vendas."],
 ]},
 privacy:{title:"Privacidade",sections:[
  ["Dados e finalidades","Em um ambiente configurado, a conta usa e-mail, nome e dados de empresa informados no cadastro, incluindo nome fantasia e CNPJ opcionais. O workspace usa nome, segmento e objetivo. A Saints guarda os modelos de CRM que você confirma e o feedback que você envia, com o comentário e a avaliação opcional. O provedor de autenticação processa credenciais e sessões. O navegador guarda as preferências de cookies."],
  ["Operadores e bases de tratamento","A identificação do controlador, a relação de operadores, as bases legais, os prazos de retenção e eventuais transferências internacionais serão definidos antes do lançamento comercial. O ambiente depende da configuração do Supabase para autenticação e banco."],
  ["Direitos e segurança","O titular pode solicitar informações, correções, exclusão e outros direitos aplicáveis. O canal oficial e os prazos serão publicados antes do lançamento. A aplicação usa controles de sessão e políticas de acesso por registro."],
  ["Assistente","Quando o chat com IA está ativo, um serviço externo processa as mensagens enviadas com sua autorização e pode usá-las para melhorar seus serviços. Use exemplos fictícios e retire dados pessoais ou confidenciais. Conversas temporárias ficam na página. Quando disponível, o histórico depende da sua escolha e pode ser excluído por você. As mensagens ficam fora dos logs operacionais."],
 ]},
 cookies:{title:"Cookies",sections:[
  ["Armazenamento essencial","A plataforma usa armazenamento local para lembrar preferências de consentimento. Em ambiente autenticado, os cookies de sessão mantêm o acesso durante a validade da sessão."],
  ["Categorias opcionais","Medição de uso e marketing podem ser habilitados ou revogados no gerenciador abaixo. Esta versão não carrega serviços dessas categorias."],
  ["Preferências","As preferências ficam no navegador até que sejam alteradas ou removidas. Você pode revogar categorias opcionais a qualquer momento."],
 ]},
 "refund-policy":{title:"Política de reembolso",sections:[
  ["Demonstração e valores","Os preços são ilustrativos e esta versão não realiza cobranças, assinaturas ou reembolsos."],
  ["Ofertas futuras","Meios de pagamento, prazos, critérios de elegibilidade, cancelamento e direitos aplicáveis serão informados antes de qualquer contratação."],
 ]},
 "acceptable-use":{title:"Uso aceitável",sections:[
  ["Uso da plataforma","Respeite os direitos de terceiros. Nos módulos demonstrativos, use exemplos fictícios. Mantenha dados de clientes, identificadores sensíveis e arquivos confidenciais fora dos formulários de teste."],
  ["Restrições","É vedado acessar contas de terceiros sem autorização, enviar conteúdo abusivo ou utilizar a plataforma para atividades ilícitas."],
 ]},
 security:{title:"Segurança",sections:[
  ["Proteção do workspace","A sessão é validada no servidor. O acesso aos modelos de CRM depende da associação e do papel da conta na organização, com políticas aplicadas também pelo banco. A demonstração usa dados fictícios e interações locais."],
  ["Comunicação de incidentes","O canal oficial de segurança será publicado antes do lançamento comercial. Evite compartilhar credenciais ou dados pessoais em comentários públicos."],
 ]},
} as const;
export const policyLinks=Object.entries(policies).map(([slug,body])=>({href:"/"+slug,title:body.title}));
