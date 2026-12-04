import {BudgetPageContent} from "./budget-page-content";
export const dynamic="force-dynamic";
export default async function FinanceBudgetsPage({searchParams}:{searchParams:Promise<{projectRef?:string|string[]}>}){const {projectRef}=await searchParams;return <BudgetPageContent projectRef={projectRef}/>;}
