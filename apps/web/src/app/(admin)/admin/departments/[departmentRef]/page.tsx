import { notFound } from "next/navigation";
import { FoundationStructurePage } from "../../../../../features/foundation-structure/foundation-structure-page";
export const dynamic="force-dynamic";
export default async function Page({params}:{params:Promise<{departmentRef:string}>}){
  const {departmentRef}=await params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(departmentRef))notFound();
  return <FoundationStructurePage departmentRoute="detail" initialDepartmentRef={departmentRef}/>;
}
