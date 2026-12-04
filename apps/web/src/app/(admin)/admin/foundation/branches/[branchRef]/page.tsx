import {notFound} from "next/navigation";
import {BranchPageContent} from "../branch-page-content";
export const dynamic="force-dynamic";
export default async function BranchDetailsPage({params}:{params:Promise<{branchRef:string}>}){const {branchRef}=await params;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(branchRef))notFound();return <BranchPageContent branchRef={branchRef}/>;}
