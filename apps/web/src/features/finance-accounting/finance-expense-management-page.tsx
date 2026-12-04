"use client";
import {useState} from "react";
import {FinanceVolunteerClaimIntake} from "./finance-volunteer-claim-intake";
import {FinanceExpenseClaimWorkspace} from "./finance-expense-claim-workspace";
import {FinanceClaimManagementWorkspace} from "./finance-claim-management-workspace";
export function FinanceExpenseManagementPage({canCreate,canView,canManage,canUploadBill,canReimburseVolunteer=false,initialCreate=false,initialRef,managedDetail=false}:{canCreate:boolean;canView:boolean;canManage:boolean;canUploadBill:boolean;canReimburseVolunteer?:boolean;initialCreate?:boolean;initialRef?:string;managedDetail?:boolean}){
 const personal=canCreate||canView;
 const [volunteerOpen,setVolunteerOpen]=useState(false),[claimRevision,setClaimRevision]=useState(0);
 const [view,setView]=useState<"managed"|"personal">(canManage?"managed":"personal");
 const [visited,setVisited]=useState({managed:canManage,personal:!canManage});
 const activate=(v:"managed"|"personal")=>{setVisited(old=>({...old,[v]:true}));setView(v);};
 if(initialCreate||initialRef&&!managedDetail)return <FinanceExpenseClaimWorkspace canCreate={canCreate} canView={canView} canUploadBill={canUploadBill} initialCreate={initialCreate} initialRef={initialRef} dedicatedRoutes/>;
 if(initialRef&&managedDetail)return <FinanceClaimManagementWorkspace initialRef={initialRef} dedicatedRoutes canCreate={canCreate}/>;
 return <div className="cg-expense-management">
  {canReimburseVolunteer&&<div className="cg-expense-volunteer-action"><button type="button" className="primary" onClick={()=>setVolunteerOpen(true)}>+ Submit Volunteer Expense Claim</button></div>}
  {volunteerOpen&&canReimburseVolunteer&&<FinanceVolunteerClaimIntake onClose={()=>{setVolunteerOpen(false);setClaimRevision(n=>n+1);}}/>}
  {canManage&&personal&&<div className="cg-reference-view-switch" role="group" aria-label="Expense management views">
   <button type="button" aria-pressed={view==="managed"} onClick={()=>activate("managed")}>Expense Management</button>
   <button type="button" aria-pressed={view==="personal"} onClick={()=>activate("personal")}>{canCreate?"My Claims / Submit Expense":"My Claims"}</button>
  </div>}
  {canManage&&visited.managed&&<div hidden={view!=="managed"&&personal}><FinanceClaimManagementWorkspace refreshToken={claimRevision} dedicatedRoutes canCreate={canCreate}/></div>}
  {personal&&visited.personal&&<div hidden={view!=="personal"&&canManage}><FinanceExpenseClaimWorkspace refreshToken={claimRevision} canCreate={canCreate} canView={canView} canUploadBill={canUploadBill} dedicatedRoutes/></div>}
 </div>;
}
