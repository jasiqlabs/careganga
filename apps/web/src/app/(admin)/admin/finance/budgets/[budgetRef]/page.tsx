import {notFound} from "next/navigation";
import {BudgetPageContent} from "../budget-page-content";
export const dynamic="force-dynamic";
export default async function BudgetDetailsPage({params}:{params:Promise<{budgetRef:string}>}){const {budgetRef}=await params;if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(budgetRef))notFound();return <BudgetPageContent budgetRef={budgetRef}/>;}
