export type DemoDeal={id:string;title:string;contact:string;company:string;stage:number;note:string;history:string[];nextContact?:string;outcome?:"won"|"lost"};
export const sampleDeals:DemoDeal[]=[
 {id:"a",title:"Pedido de orçamento para manutenção",contact:"Rafa Lima",company:"Oficina Horizonte",stage:0,note:"",history:[]},
 {id:"b",title:"Revisão de campanha",contact:"Lia Gomes",company:"Estúdio Aurora",stage:1,note:"",history:[]},
 {id:"c",title:"Proposta de serviço",contact:"Davi Reis",company:"Casa Brisa",stage:2,note:"",history:[]},
];
