import { FoundationStructurePage } from "../../../../features/foundation-structure/foundation-structure-page";
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<{section?:string|string[]}>}){
  const {section}=await searchParams;
  return <FoundationStructurePage initialSection={section==="profile"||section==="geography"?section:undefined}/>;
}
