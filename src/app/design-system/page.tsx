import Image from "next/image";
import { ArrowDown, ArrowUp, Crosshair, Layers3, Orbit } from "lucide-react";
import { brand } from "@/config/brand";
import { Signature } from "@/components/layout/Signature";
import { TokenLibrary } from "@/components/ui/TokenLibrary";
import { SampleDialog } from "@/components/ui/SampleDialog";
export const metadata = { title: "Fundação visual · Saints Design System", robots: { index: false, follow: false } };
export default function Foundation() {
  return <div id="inicio"><a href="#conteudo" className="skip">Ir para o conteúdo</a>
    <header><div className="wrap mast"><a href="#inicio" aria-label="Saints, início"><Signature/></a><span className="product">{brand.system}</span>
    <nav aria-label="Navegação principal"><a href="#visao">Visão geral</a><a href="#tokens">Tokens</a><a href="#componentes">Componentes</a></nav></div></header>
    <main id="conteudo" className="wrap"><section id="visao" className="overview">
      <div className="intro"><div className="eyebrow"><span className="line"/>Biblioteca de interface</div>
      <h1>Fundação<br/>visual<span>.</span></h1><p>Identidade, tokens e componentes que dão forma à experiência Saints.</p>
      <a href="#componentes" className="button primary">Explorar componentes <ArrowDown size={16}/></a></div>
      <figure className="specimen"><div className="spec-grid"/><Image src="/graphics/orbita.webp" width={1000} height={667} alt="Dois anéis de metal acetinado entrelaçados em planos distintos" preload unoptimized/>
      <span className="cross top" aria-hidden="true">+</span><span className="cross bottom" aria-hidden="true">+</span>
      <figcaption><span><Orbit size={15}/> Órbita</span><span>Estudo de material</span></figcaption></figure>
    </section>
    <section id="tokens" className="section"><div className="section-kicker"><Crosshair size={15}/>Fundamentos</div><h2>Tokens visuais</h2><p className="description">Valores compartilhados que mantêm a interface consistente.</p><TokenLibrary/></section>
    <section id="componentes" className="section"><div className="section-kicker"><Layers3 size={16}/>Biblioteca</div><h2>Componentes</h2><p className="description">Controles reutilizáveis em uma interação de demonstração.</p><SampleDialog/></section></main>
    <footer><div className="wrap footer-inner"><Signature/><span>{brand.system} · v{brand.release}</span><a href="#inicio">Voltar ao topo <ArrowUp size={14}/></a></div></footer></div>;
}
