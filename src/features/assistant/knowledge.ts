import { questions } from "@/config/landing";
export type AssistantStep = "budget" | "agenda" | "proposal";
type Answer = readonly [string, string, string, AssistantStep?];

export const knowledge: readonly Answer[] = [
  [
    "Tenho um cliente aguardando um orçamento. O que faço agora?",
    "orcamento orcamentos pedido aguardando esperando cliente whatsapp",
    "Abra Orçamentos, escolha Novo orçamento, selecione o cliente e o veículo e adicione os serviços do catálogo. Ao compartilhar, copie ou abra o link individual pelo WhatsApp do estúdio.",
    "budget",
  ],
  [
    "Como funciona a aprovação do orçamento pelo celular?",
    "proposta aprovacao celular link recusar validade",
    "O cliente abre o link individual recebido no WhatsApp, visualiza apenas o orçamento do seu veículo e aprova ou recusa sem precisar criar conta. A decisão fica registrada com data e hora.",
    "proposal",
  ],
  [
    "Como reservar um box na agenda?",
    "agenda box reserva horario semana conflito bloqueio",
    "Abra Agenda para alternar entre as visões Dia e Semana completa. Clique em + Nova reserva, em um horário livre ou use Reservar box direto a partir de um orçamento aprovado.",
    "agenda",
  ],
  [
    "Como acompanhar os carros do dia no Hoje?",
    "hoje patio chegada execucao pronto entrega",
    "Na tela Hoje, acompanhe cada box e avance o veículo por Chegada, Em execução, Pronto para entrega e Entregue. Na entrega, registre a próxima data de manutenção.",
    "agenda",
  ],
  [
    "Quem precisa de retorno de manutenção?",
    "retorno retornos manutencao lembrete whatsapp",
    "Confira a Lista de retorno manual na tela Hoje ou em Clientes e veículos. Edite a mensagem, abra o WhatsApp manualmente e marque se o contato gerou uma nova reserva.",
    "agenda",
  ],
  [
    "O que é a Saints?",
    "saints estetica automotiva estudio plataforma",
    "A Saints Estética Automotiva reúne orçamentos pelo WhatsApp, aprovação pelo celular, agenda por box, operação diária no Hoje, lista de retorno e Saints IA em um único painel.",
    "budget",
  ],
  [
    "Onde cadastro serviços, preços e boxes?",
    "servicos precos boxes configuracoes equipe dono recepcao",
    "O Dono acessa Configurações para cadastrar serviços com duração e preço base, organizar os boxes disponíveis e convidar ou desativar membros da equipe.",
  ],
  ...questions.map(([question, answer]): Answer => [question, "", answer]),
];

const normalize = (value: string) => value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
export function localReply(question: string): { answer: string; next?: AssistantStep } {
  const text = normalize(question);
  const tokens = new Set(text.match(/[a-z]{3,}/g));
  let best = 0;
  let reply: { answer: string; next?: AssistantStep } = {
    answer:
      "Ainda não encontrei essa resposta na base da Saints Estética Automotiva. Pergunte sobre orçamentos, agenda por box, operação no Hoje, retornos ou configurações do estúdio.",
  };
  for (const [title, terms, answer, next] of knowledge) {
    const score = text === normalize(title) ? 100 : normalize(terms).split(" ").filter(term => tokens.has(term)).length;
    if (score > best) {
      best = score;
      reply = { answer, next };
    }
  }
  return reply;
}
