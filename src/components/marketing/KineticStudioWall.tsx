import { Bot, CalendarCheck2, Car, MapPin, MessageSquareText, Sparkles } from "lucide-react";

const tiles = [
  { metric: "Boxes", label: "Visão Dia e Semana", Icon: CalendarCheck2 },
  { metric: "Horários", label: "Sem sobreposição", Icon: Sparkles },
  { metric: "Pátio", label: "Chegada à entrega", Icon: Car },
  { metric: "Orçamento", label: "WhatsApp editável", Icon: MessageSquareText },
  { metric: "Maps", label: "Link de avaliação", Icon: MapPin },
  { metric: "Saints IA", label: "Apoio operacional", Icon: Bot },
] as const;

export function KineticStudioWall() {
  return (
    <div className="kinetic-wall" aria-hidden="true">
      <div className="kinetic-wall-grid">
        <div className="kinetic-wall-col kinetic-wall-col--up">
          {tiles.slice(0, 3).map(({ metric, label, Icon }) => (
            <div className="kinetic-tile" key={metric} data-spotlight="">
              <span className="kinetic-tile-icon"><Icon size={16} strokeWidth={1.6}/></span>
              <strong>{metric}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
        <div className="kinetic-wall-col kinetic-wall-col--down">
          {tiles.slice(3, 6).map(({ metric, label, Icon }) => (
            <div className="kinetic-tile" key={metric} data-spotlight="">
              <span className="kinetic-tile-icon"><Icon size={16} strokeWidth={1.6}/></span>
              <strong>{metric}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
