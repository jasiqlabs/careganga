// Read the canonical CG11 payroll dashboard without deriving salary or payment facts in Finance.
export type PayrollPanel={title:string;fields:{label:string;value:string}[];failed?:boolean;note?:string};
export function payrollDashboardPanel(raw:unknown,format:(minor:string)=>string):PayrollPanel{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Payroll summary unavailable");
 const r=raw as Record<string,unknown>;
 if(typeof r.period!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.period))throw Error("Payroll period unavailable");
 const title="Payroll summary · "+r.period;
 const note="Current payroll period and permitted payroll branch scope; independent of ledger date, project and payment-mode filters. Approved payroll and verified payouts are distinct from posted ledger expense.";
 if(r.selected===null)return {title,fields:[{label:"Payroll runs",value:"No runs recorded for this period"}],note};
 if(!r.selected||typeof r.selected!=="object"||Array.isArray(r.selected))throw Error("Payroll summary unavailable");
 const s=r.selected as Record<string,unknown>;
 if(s.period!==r.period)throw Error("Payroll period mismatch");
 const integer=(k:string)=>{const n=s[k];if(typeof n!=="number"||!Number.isSafeInteger(n)||n<0)throw Error("Payroll count unavailable");return String(n);};
 const amount=(k:string)=>{const n=s[k];if(typeof n!=="string"||!/^\d+$/.test(n))throw Error("Payroll amount unavailable");return format(n);};
 return {title,note,fields:[
  {label:"Approved payroll runs",value:integer("approvedRuns")},
  {label:"Pending approvals",value:integer("pendingApprovals")},
  {label:"Employees in approved runs",value:integer("employees")},
  {label:"Gross salary",value:amount("gross")},
  {label:"Deductions",value:amount("deductions")},
  {label:"Net salary",value:amount("net")},
  {label:"Verified paid amount",value:amount("paid")},
  {label:"Outstanding salary",value:amount("outstanding")},
  {label:"Unresolved payout amount",value:amount("unresolvedMinor")}
 ]};
}
