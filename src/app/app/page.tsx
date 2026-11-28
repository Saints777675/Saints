import {Overview} from "@/features/workspace/Overview";
import {loadWorkspace} from "@/lib/auth";
export default async function Page(){
  const {workspace}=await loadWorkspace();
  return <Overview base="/app" displayName={workspace?.display_name}/>;
}
