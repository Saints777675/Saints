import { SectionPage } from "@/features/workspace/SectionPage";
type Props={params:Promise<{section:string;view:string}>;searchParams:Promise<{organization?:string;page?:string}>};
export default async function Page({params,searchParams}:Props){
  const [{section,view},{organization,page}]=await Promise.all([params,searchParams]);
  return <SectionPage section={section} view={view} organization={organization} page={page} demo={false}/>;
}
