import {notFound} from "next/navigation";
import WorkspacePage from "../workspace-page";
export const dynamic="force-dynamic";
export const metadata={title:"Beneficiary Details | CareGanga Foundation",robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{ref:string}>}){
 const {ref}=await params;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref))notFound();
 return <WorkspacePage initialRef={ref}/>;
}
