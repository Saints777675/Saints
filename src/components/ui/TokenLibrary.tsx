"use client";
import { useRef, useState } from "react";
import { Copy, Fingerprint, Ruler, Type } from "lucide-react";
import { brand } from "@/config/brand";
const panels = [{name:"Cores", icon:Fingerprint},{name:"Tipografia",icon:Type},{name:"Espaçamento",icon:Ruler}] as const;
const swatches = [
  ["Preto","black"],["Fundo","bg"],["Superfície","surface"],["Grafite","interactive"],["Prata","secondary"],["Branco","white"],
] as const;
import palette from "@/styles/palette.json";
export function TokenLibrary() {
  const [tab,setTab] = useState(0);
  const [message,setMessage] = useState("");
  const buttons = useRef<(HTMLButtonElement|null)[]>([]);
  function select(index: number) {setTab(index);setMessage("");}
  async function copy(hex: string) {
    try {await navigator.clipboard.writeText(hex);setMessage("Cor copiada: "+hex);}
    catch {setMessage("Valor para copiar: "+hex);}
  }
  return <><div role="tablist" aria-label="Categorias de tokens" className="switcher">
    {panels.map(({name,icon:Icon},i)=><button key={name} type="button" id={"tab-"+i} ref={el=>{buttons.current[i]=el;}} role="tab" aria-controls={"panel-"+i} aria-selected={i===tab} tabIndex={tab===i ? 0 : -1} onClick={()=>select(i)} onKeyDown={e=>{
      const keys: Record<string, number>={ArrowRight:(i+1)%3,ArrowLeft:(i+2)%3,Home:0,End:2};
      if(e.key in keys){e.preventDefault();select(keys[e.key]);buttons.current[keys[e.key]]?.focus();}
    }}><Icon size={15}/>{name}</button>)}</div>
    {panels.map(({name},i)=><div key={name} id={"panel-"+i} aria-labelledby={"tab-"+i} role="tabpanel" hidden={i!==tab} tabIndex={0}>
    {i===0 && <div className="swatches">{swatches.map(([label,key])=><button className="swatch" type="button" key={key} onClick={()=>copy(palette[key])} aria-label={`Copiar ${label}, ${palette[key]}`}><span className="chip" style={{backgroundColor:palette[key]}}/><span className="swatch-label">{label}<Copy size={13}/></span><code>{palette[key]}</code></button>)}</div>}
    {i===1 && <div className="type-spec"><span className="type-big">Aa</span><div><h3>Geist Sans</h3><p>{brand.promise}</p><code>Geist Mono · 0123456789</code></div></div>}
    {i===2 && <div className="space-spec">{[4,8,12,16,20,24,32,40,48,64,80,96,128].map(s=><div key={s}><i style={{height:s}}/><code>{s}</code></div>)}</div>}</div>)}
    <div className="feedback" role="status">{message}</div></>;
}
