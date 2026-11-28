import { SectionPage } from "@/features/workspace/SectionPage";
type Props={params:Promise<{section:string;view:string}>;searchParams:Promise<{organization?:string}>};
export default async function Page({params,searchParams}:Props){
  const [{section,view},{organization}]=await Promise.all([params,searchParams]);
  return <SectionPage section={section} view={view} organization={organization} demo={true}/>;
}
