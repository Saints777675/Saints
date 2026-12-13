import Link from "next/link";
import { loadWorkspace } from "@/lib/auth";
import { WorkspaceForm } from "@/features/account/AccountForm";
import { SignOutForm } from "@/features/account/SignOutForm";
import { CookieControls } from "@/features/public/CookieControls";
import { notFound } from "next/navigation";
import { currentWorkspace } from "@/server/modules/organizations/experience";
import { organizationAccess } from "@/server/modules/organizations/access";
import { BusinessProfileForm, type BusinessProfile } from "./BusinessProfileForm";

const settingsTitles:Record<string,string>={profile:"Perfil",workspace:"Seu espaço",security:"Segurança",privacy:"Privacidade",appearance:"Aparência"};
export async function Settings({demo,view,organization}:{demo:boolean;view?:string;organization?:string}){
 const title=view?settingsTitles[view]:"Configurações";
 if(demo)return <><h1>{title}</h1><p>Preferências da demonstração neste navegador.</p>
 {(!view||view==="privacy")&&<CookieControls/>}
 {view==="appearance"&&<p>A demonstração usa a identidade escura da Saints.</p>}
 <div className="sa-links"><Link prefetch={false} href="/demo">Reiniciar demonstração</Link><Link prefetch={false} href="/login">Entrar em uma conta</Link></div></>;
 const {user,workspace:data}=await loadWorkspace();
 const active=(!view||view==="workspace")?await currentWorkspace(organization).catch(()=>undefined):undefined;
 if (organization&&(!view||view==="workspace")&&!active) notFound();
 if ((!view||view==="workspace")&&active?.plan!=="pro") {
   const fallback:BusinessProfile={business_name:active?.name??data?.name??"",hours:"",services:"",payment:""};
   const result=active?await organizationAccess(active.id,"read").then(({client})=>
     client.from("organization_business_profiles").select("business_name,hours,services,payment").eq("organization_id",active.id).maybeSingle()
   ).catch(()=>null):null;
   const available=Boolean(result&&!result.error);
   return <><h1>Minha Empresa</h1>
     <section className="sa-card" aria-label="Dados do negócio">
       {active?<BusinessProfileForm key={active.id} organization={active.id} profile={result?.data??fallback} available={available} editable={available&&(active.role==="owner"||active.role==="admin")}/>:<p>Escolha uma empresa à qual você tem acesso.</p>}
     </section>
     <footer className="essential-business-footer"><Link prefetch={false} href="/forgot-password">Alterar senha</Link><SignOutForm/></footer>
   </>;
 }
 return <><h1>{title}</h1>
 {(!view||view==="profile"||view==="workspace")&&<section className="sa-card"><h2>Perfil e espaço</h2><p>Conta {user.user_metadata.account_type==="PJ"?"Pessoa Jurídica":"Pessoa Física"}</p>
 {data?<WorkspaceForm profile={data.display_name} name={data.name} segment={data.segment} objective={data.objective}/>:<p>O workspace está indisponível.</p>}</section>}
 {(!view||view==="security")&&<section className="sa-card"><h2>Segurança e conta</h2><div className="sa-links"><Link prefetch={false} href="/forgot-password">Alterar senha por e-mail</Link><Link prefetch={false} href="/app/plans">Consultar planos</Link></div><SignOutForm/></section>}
 {(!view||view==="privacy")&&<section className="sa-card"><h2>Privacidade e preferências</h2><CookieControls/></section>}
 {(!view||view==="appearance")&&<section className="sa-card"><h2>Tema</h2><p>A interface usa o tema escuro da Saints.</p></section>}</>;
}
