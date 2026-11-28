import { SectionPage } from "@/features/workspace/SectionPage";
export default async function Page({params}:{params:Promise<{section:string}>}){
 return <SectionPage demo section={(await params).section}/>;
}
