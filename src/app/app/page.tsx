import {Overview} from "@/features/workspace/Overview";
import {loadWorkspace} from "@/lib/auth";
import {listFollowUps} from "@/server/modules/crm/opportunities";
import {FollowUps} from "@/features/workspace/FollowUps";
export default async function Page(){
  const {workspace}=await loadWorkspace();
  const items=await listFollowUps().catch(()=>null);
  return <Overview base="/app" displayName={workspace?.display_name}>
    {items?<FollowUps items={items.map(item=>({...item,href:`/app/crm/${item.crm_id}?organization=${item.organization_id}&opportunity=${item.id}#oportunidade-${item.id}`}))}/>:<p role="status">A agenda está indisponível. Atualize a página para tentar novamente.</p>}
  </Overview>;
}
