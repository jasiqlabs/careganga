"use client";
import {useState} from "react";
import {FinanceExpenseClaimWorkspace} from "./finance-expense-claim-workspace";
import {FinanceClaimManagementWorkspace} from "./finance-claim-management-workspace";
export function FinanceExpenseManagementPage({canCreate,canView,canManage}:{canCreate:boolean;canView:boolean;canManage:boolean}){
 const personal=canCreate||canView;
 const [view,setView]=useState<"managed"|"personal">(canManage?"managed":"personal");
 return <div className="cg-expense-management">
  {canManage&&personal&&<div className="cg-reference-view-switch" role="group" aria-label="Expense management views">
   <button type="button" aria-pressed={view==="managed"} onClick={()=>setView("managed")}>Expense Management</button>
   <button type="button" aria-pressed={view==="personal"} onClick={()=>setView("personal")}>{canCreate?"My Claims / Submit Expense":"My Claims"}</button>
  </div>}
  {canManage&&<div hidden={view!=="managed"&&personal}><FinanceClaimManagementWorkspace/></div>}
  {personal&&<div hidden={view!=="personal"&&canManage}><FinanceExpenseClaimWorkspace canCreate={canCreate} canView={canView}/></div>}
 </div>;
}
