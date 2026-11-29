/** Original Finance Dashboard and Ledger are entry points to one CG09 report owner. */
export function financeReportEntry(view:unknown){
 return view==="general-ledger"
  ?{active:"financeReports" as const,initialView:"general-ledger" as const,title:"Ledger"}
  :{active:"financeDashboard" as const,initialView:"summary" as const,title:"Finance Dashboard"};
}
