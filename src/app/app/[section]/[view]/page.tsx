import { SectionPage } from "@/features/workspace/SectionPage";
type Props={params:Promise<{section:string;view:string}>;searchParams:Promise<{organization?:string;page?:string;opportunity?:string;novo?:string;conversationId?:string}>};
export default async function Page({params,searchParams}:Props){
  const [{section,view},{organization,page,opportunity,novo,conversationId}]=await Promise.all([params,searchParams]);
  return <SectionPage section={section} view={view} organization={organization} page={page} opportunity={opportunity} start={novo==="1"} conversationId={conversationId} demo={false}/>;
}
