export const planCatalog=[
  {id:"free",name:"Free",price:"R$ 0",capacity:"Um workspace",description:"Para conhecer o espaço de trabalho.",demoSimulationLimit:3},
  {id:"plus",name:"Plus",price:"R$ 49",capacity:"Até três CRMs",description:"Para organizar mais de um CRM.",demoSimulationLimit:null},
  {id:"pro",name:"Pro",price:"R$ 149",capacity:"Até dez CRMs",description:"Para acompanhar vendas e relatórios.",demoSimulationLimit:null},
  {id:"ultra",name:"Ultra",price:"R$ 399",capacity:"Múltiplos workspaces",description:"Para coordenar vários espaços de trabalho.",demoSimulationLimit:null},
  {id:"enterprise",name:"Enterprise",price:"Sob consulta",capacity:"Governança sob medida",description:"Para operações com governança própria.",demoSimulationLimit:null},
] as const;

export const demoUsage={plan:planCatalog[0].name,used:0,limit:planCatalog[0].demoSimulationLimit} as const;
