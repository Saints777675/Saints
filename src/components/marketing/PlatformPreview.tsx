import { Activity, Bot, Columns3, LayoutGrid, Workflow } from "lucide-react";
const views = [
  {name:"Visão geral", icon:LayoutGrid, metrics:[["Conversas abertas","12"],["Em negociação","8"],["Ações previstas","3"]], title:"Atividade recente",rows:[["Pedido de orçamento","Atendimento"],["Proposta de serviço","Vendas"],["Retorno agendado","CRM"]]},
  {name:"CRM", icon:Columns3, metrics:[["Novos contatos","4"],["Em conversa","6"],["Propostas","2"]], title:"Oportunidades",rows:[["Estúdio Aurora","Primeiro contato"],["Oficina Horizonte","Em conversa"],["Casa Brisa","Proposta"]]},
  {name:"Automações",icon:Workflow,metrics:[["Modelos","3"],["Em revisão","2"],["Simulados","1"]],title:"Fluxos de exemplo",rows:[["Receber solicitação","Triagem"],["Preparar retorno","Acompanhamento"],["Revisar orçamento","Lembrete"]]},
  {name:"Saints AI",icon:Bot,metrics:[["Retornos","3"],["Prioridades","2"],["Sugestões","1"]],title:"Resumo ilustrativo do assistente",rows:[["Revisar propostas abertas","Hoje"],["Conferir contatos recentes","Esta semana"],["Organizar retornos","Sugestão"]]},
] as const;
export function PlatformPreview(){
  return <div className="preview">
    <div className="preview-bar"><span><i/> Dados demonstrativos</span><span>Workspace Saints</span></div>
    <div className="preview-body">
      <div className="preview-nav" role="radiogroup" aria-label="Vistas da demonstração">
        {views.map(({name,icon:Icon},index)=>(
          <label key={name}>
            <input type="radio" name="platform-preview" value={index} defaultChecked={index===0} aria-controls={"preview-panel-"+index}/>
            <span><Icon size={16} aria-hidden="true"/>{name}</span>
          </label>
        ))}
      </div>
      {views.map((view,index)=>(
        <section className="preview-content" key={view.name} id={"preview-panel-"+index} aria-labelledby={"preview-heading-"+index}>
          <h3 id={"preview-heading-"+index}>{view.name}</h3>
          <dl>{view.metrics.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <h4><Activity size={15} aria-hidden="true"/>{view.title}</h4>
          <ul>{view.rows.map(([label,state])=><li key={label}><span>{label}</span><small>{state}</small></li>)}</ul>
        </section>
      ))}
    </div>
  </div>;
}
