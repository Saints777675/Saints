import Link from "next/link";
import { loadWorkspace } from "@/lib/auth";
import { WorkspaceForm } from "@/features/account/AccountForm";
import { signOut } from "@/features/account/actions";
import { Button } from "@/components/ui/controls";
import { CookieControls } from "@/features/public/CookieControls";

const settingsTitles:Record<string,string>={profile:"Perfil",workspace:"Workspace",security:"Segurança",privacy:"Privacidade",appearance:"Aparência"};
export async function Settings({demo,view}:{demo:boolean;view?:string}){
 const title=view?settingsTitles[view]:"Configurações";
 if(demo)return <><h1>{title}</h1><p>Preferências da demonstração neste navegador.</p>
 {(!view||view==="privacy")&&<CookieControls/>}
 {view==="appearance"&&<p>A demonstração usa a identidade escura da Saints.</p>}
 <div className="sa-links"><Link prefetch={false} href="/demo">Reiniciar demonstração</Link><Link prefetch={false} href="/login">Entrar em uma conta</Link></div></>;
 const {user,workspace:data}=await loadWorkspace();
 return <><h1>{title}</h1>
 {(!view||view==="profile"||view==="workspace")&&<section className="sa-card"><h2>Perfil e workspace</h2><p>Conta {user.user_metadata.account_type==="PJ"?"Pessoa Jurídica":"Pessoa Física"}</p>
 {data?<WorkspaceForm profile={data.display_name} name={data.name} segment={data.segment} objective={data.objective}/>:<p>O workspace está indisponível.</p>}</section>}
 {(!view||view==="security")&&<section className="sa-card"><h2>Segurança e conta</h2><div className="sa-links"><Link prefetch={false} href="/forgot-password">Alterar senha por e-mail</Link><Link prefetch={false} href="/app/plans">Consultar planos</Link></div><form action={signOut}><Button type="submit" variant="secondary">Sair</Button></form></section>}
 {(!view||view==="privacy")&&<section className="sa-card"><h2>Privacidade e preferências</h2><CookieControls/></section>}
 {(!view||view==="appearance")&&<section className="sa-card"><h2>Tema</h2><p>A interface usa o tema escuro da Saints.</p></section>}</>;
}
