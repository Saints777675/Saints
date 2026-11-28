import { SectionPage } from "@/features/workspace/SectionPage";
type Props={params:Promise<{section:string;view:string}>;searchParams:Promise<{organization?:string;page?:string;opportunity?:string}>};
export default async function Page({params,searchParams}:Props){
  const [{section,view},{organization,page,opportunity}]=await Promise.all([params,searchParams]);
  return <SectionPage section={section} view={view} organization={organization} page={page} opportunity={opportunity} demo={false}/>;
}
