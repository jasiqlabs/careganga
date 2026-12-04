import {notFound} from "next/navigation";
import {ExpensePageContent} from "../../expense-page-content";
export const dynamic="force-dynamic";
export default async function ManageClaimPage({params}:{params:Promise<{claimRef:string}>}){const {claimRef}=await params;if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(claimRef))notFound();return <ExpensePageContent claimRef={claimRef} managed/>;}
