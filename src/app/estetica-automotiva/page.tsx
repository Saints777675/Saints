import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CalendarDays,
  ClipboardList,
  Gauge,
  Settings,
  Users,
} from "lucide-react";
import { MarketingFrame } from "@/components/marketing/MarketingFrame";
import { brand } from "@/config/brand";
import { openStudioAccessEnabled } from "@/config/environment";
import { automotiveSegment } from "@/config/segments";
import { canIndex, siteOrigin } from "@/config/site";

const title = `${brand.name} para ${automotiveSegment.name}`;
const description =
  "Conheça o que é a Saints na Estética Automotiva, o que ela resolve e todas as funcionalidades para gerenciar orçamentos, boxes, operação diária e retornos do seu estúdio.";
const message = "Olá! Conheci a Saints para Estética Automotiva e quero saber como ela pode ajudar meu estúdio.";
const whatsappUrl = `https://wa.me/${brand.pilotWhatsApp}?text=${encodeURIComponent(message)}`;

const whatItIs = [
  [
    "Feita para venda por orçamento",
    "Projetada para estúdios que executam serviços técnicos como polimento, vitrificação cerâmica, aplicação de PPF, higienização e detalhamento automotivo.",
  ],
  [
    "Um só painel do orçamento à entrega",
    "Reúne clientes, veículos por placa, catálogo de serviços, orçamentos com link individual, agenda por box, controle de pátio no Hoje, retornos de manutenção e Saints IA.",
  ],
  [
    "Sem fricção para o cliente final",
    "O dono do carro recebe o orçamento no WhatsApp e aprova ou recusa direto pelo celular, sem precisar baixar aplicativo nem criar conta.",
  ],
] as const;

const problems = [
  [
    "Orçamentos espalhados em conversas",
    "Cadastre o cliente e todos os veículos dele uma única vez. Monte orçamentos com itens do catálogo, quantidades, validade e cálculo automático no servidor.",
  ],
  [
    "Confirmações sem registro formal",
    "Compartilhe um link individual pelo WhatsApp do estúdio. A aprovação ou recusa do cliente fica gravada com data, hora e proteção contra alterações repetidas.",
  ],
  [
    "Choques de horário nos boxes",
    "Organize o trabalho por box nas visões Dia e Semana completa. O sistema bloqueia reservas sobrepostas no servidor e no banco, inclusive em bloqueios e serviços de vários dias.",
  ],
  [
    "Falta de visibilidade do que está no pátio",
    "Acompanhe na tela Hoje cada veículo por box — da chegada à execução, pronto para entrega e entregue — com a descrição exata do serviço do dia.",
  ],
  [
    "Manutenções esquecidas após a entrega",
    "Ao concluir a entrega, registre a próxima data de manutenção. O veículo fica atualizado e entra automaticamente na lista manual de retorno para contato pelo WhatsApp.",
  ],
  [
    "Tempo perdido conferindo dados manualmente",
    "Use a Saints IA em qualquer tela do painel para conferir agenda, orçamentos, retornos e preços, preparar mensagens editáveis no WhatsApp ou propor ajustes com sua confirmação.",
  ],
] as const;

const steps = [
  [
    "Cadastre cliente e veículos",
    "Guarde nome, WhatsApp e quantos veículos o cliente tiver, com busca rápida por nome, telefone ou placa.",
  ],
  [
    "Envie o orçamento pelo WhatsApp",
    "Selecione os serviços do catálogo, ajuste quantidades e validade e compartilhe o link exclusivo pelo WhatsApp do estúdio.",
  ],
  [
    "Receba a decisão pelo celular",
    "O cliente vê apenas o orçamento do seu veículo e aprova ou recusa em segundos, sem criar conta, com data e hora registradas.",
  ],
  [
    "Reserve o box na agenda",
    "A partir do orçamento aprovado ou direto na grade, escolha box, data, horário e descrição do serviço do dia — com suporte a vários dias e bloqueios.",
  ],
  [
    "Execute no Hoje e programe o retorno",
    "Avance o veículo por chegada, execução, pronto e entregue. Na entrega, defina a próxima manutenção para alimentar a lista manual de retorno.",
  ],
] as const;

const modules = [
  [
    "Hoje · Operação diária por box",
    "Mostra o resumo do dia e os veículos alocados em cada box com descrição detalhada do serviço, linha do tempo com horários de chegada, execução, pronto e entrega, e barra de entrega exigindo próxima data de manutenção ou justificativa explícita.",
    Gauge,
  ],
  [
    "Agenda por box · Dia e Semana completa",
    "Alterna entre visão Dia (horários por box) e Semana completa (todos os dias da semana com filtro por box e opção de domingo). Permite agendar pelo botão ou clicando na grade, bloquear horários, remarcar, registrar falta e impedir sobreposição.",
    CalendarDays,
  ],
  [
    "Orçamentos e aprovação pelo celular",
    "Cria rascunhos vinculados ao cliente e veículo com itens do catálogo, validade configurável, filtros por status (Rascunho, Enviado, Aprovado, Recusado e Expirado), histórico completo e link público individual sem login.",
    ClipboardList,
  ],
  [
    "Clientes, veículos e lista de retorno",
    "Centraliza todos os contatos com múltiplos veículos vinculados por placa, mostra último serviço e próxima manutenção em cada carro e traz a lista manual de retorno com mensagem editável para abrir no WhatsApp e registrar se gerou nova reserva.",
    Users,
  ],
  [
    "Saints IA operacional",
    "Disponível no menu e em um painel rápido sobre qualquer tela do estúdio. Ajuda no uso da plataforma, confere dados reais, prepara mensagens editáveis no WhatsApp, cria prévias de fotos e vídeos e propõe edições de preço ou agenda sempre com confirmação humana.",
    Bot,
  ],
  [
    "Configurações do estúdio (Dono e Recepção)",
    "Área exclusiva do dono para cadastrar serviços com duração (horas ou dias) e preço base, definir boxes disponíveis e ordem na agenda, convidar e desativar membros da equipe com isolamento completo por estúdio.",
    Settings,
  ],
] as const;

export function generateMetadata(): Metadata {
  const origin = siteOrigin();
  const index = canIndex();
  return {
    title,
    description,
    robots: { index, follow: index },
    alternates: origin ? { canonical: origin + automotiveSegment.href } : undefined,
  };
}

export default function AutomotivePage() {
  const openAccess = openStudioAccessEnabled();
  return <MarketingFrame>
    <section className="landing-hero segment-hero" aria-labelledby="automotive-title">
      <div className="hero-grid" aria-hidden="true"/>
      <div className="hero-copy">
        <span className="overline">{automotiveSegment.badge}</span>
        <h1 id="automotive-title">{title}</h1>
        <p>{description}</p>
        <div className="hero-actions">
          {openAccess ? (
            <Link prefetch={false} className="button primary" href="/app">
              Abrir painel <ArrowRight size={16} aria-hidden="true"/>
            </Link>
          ) : <>
            <Link prefetch={false} className="button primary" href="/register">
              Criar conta <ArrowRight size={16} aria-hidden="true"/>
            </Link>
            <Link prefetch={false} className="button secondary" href="/login">
              Entrar no painel
            </Link>
          </>}
          <a className="button secondary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            Falar sobre meu estúdio <ArrowUpRight size={16} aria-hidden="true"/>
          </a>
        </div>
      </div>
    </section>

    <section className="wrap marketing-block" aria-labelledby="automotive-what-is">
      <div className="section-lead">
        <div>
          <span className="overline">O que é</span>
          <h2 id="automotive-what-is">A plataforma operacional da Saints para estúdios automotivos</h2>
        </div>
        <p>Em vez de planilhas, cadernos e mensagens soltas no WhatsApp, seu estúdio opera em um único espaço privado configurado para a rotina de estética automotiva.</p>
      </div>
      <div className="feature-list">
        {whatItIs.map(([name, detail]) => <article key={name}>
          <h3>{name}</h3>
          <p>{detail}</p>
        </article>)}
      </div>
    </section>

    <section className="wrap marketing-block" aria-labelledby="automotive-problems">
      <div className="section-lead">
        <div>
          <span className="overline">O que ela resolve</span>
          <h2 id="automotive-problems">O que a Saints resolve no seu estúdio</h2>
        </div>
        <p>Cada recurso ataca diretamente os gargalos que fazem um estúdio perder orçamentos, atrasar entregas ou esquecer revisões recorrentes.</p>
      </div>
      <div className="feature-list">
        {problems.map(([name, detail]) => <article key={name}>
          <h3>{name}</h3>
          <p>{detail}</p>
        </article>)}
      </div>
    </section>

    <section className="wrap marketing-block" aria-labelledby="automotive-workflow">
      <div className="section-lead">
        <div>
          <span className="overline">O que ela faz</span>
          <h2 id="automotive-workflow">Do orçamento ao retorno de manutenção</h2>
        </div>
        <p>Um fluxo simples, pensado para ser usado na bancada da recepção e no celular do dono sem curvas longas de aprendizado.</p>
      </div>
      <ol className="step-list">
        {steps.map(([name, detail], index) => <li key={name}>
          <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
          <h3>{name}</h3>
          <p>{detail}</p>
        </li>)}
      </ol>
    </section>

    <section className="wrap marketing-block" aria-labelledby="automotive-features">
      <div className="section-lead">
        <div>
          <span className="overline">Funcionalidades detalhadas</span>
          <h2 id="automotive-features">Tudo o que você encontra no painel</h2>
        </div>
        <p>Todos os módulos trabalham conectados entre si, preservando histórico e isolamento de dados por estúdio.</p>
      </div>
      <div className="feature-list">
        {modules.map(([name, detail, Icon]) => <article key={name}>
          <Icon size={22} strokeWidth={1.5} aria-hidden="true"/>
          <h3>{name}</h3>
          <p>{detail}</p>
        </article>)}
      </div>
    </section>

    <section className="wrap marketing-block" aria-labelledby="studio-team">
      <span className="overline">Permissões claras</span>
      <h2 id="studio-team">Cada pessoa tem acesso ao que precisa</h2>
      <p>O <strong>Dono</strong> organiza serviços, preços base, boxes disponíveis, convites e desativação de membros. A <strong>Recepção</strong> usa o mesmo painel para operar Hoje, Agenda, Orçamentos, Clientes e veículos e a Saints IA — sem acesso às configurações restritas do estúdio.</p>
    </section>

    <section className="final-cta" aria-labelledby="studio-start">
      <div>
        <h2 id="studio-start">Comece a organizar seu estúdio</h2>
        <p>{openAccess
          ? "O painel da Saints Estética Automotiva está aberto para acesso livre. Entre direto e teste Hoje, Agenda, Orçamentos, Clientes e Saints IA."
          : "Crie sua conta gratuitamente para cadastrar seu estúdio ou entre com seu acesso para abrir o painel da Saints Estética Automotiva."}</p>
        <div className="hero-actions">
          {openAccess ? <>
            <Link prefetch={false} className="button primary" href="/app">Abrir painel <ArrowRight size={16} aria-hidden="true"/></Link>
            <a className="button secondary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              Falar sobre meu estúdio <ArrowUpRight size={16} aria-hidden="true"/>
            </a>
          </> : <>
            <Link prefetch={false} className="button primary" href="/register">Criar conta <ArrowRight size={16} aria-hidden="true"/></Link>
            <Link prefetch={false} className="button secondary" href="/login">Entrar no painel</Link>
          </>}
        </div>
      </div>
    </section>
  </MarketingFrame>;
}
