/** Pure presentation helpers. No ledger amounts or payment status are fabricated. */
export type FinanceDashboardMonth={month:string;incomeMinor:string;expenseMinor:string;cashInMinor:string;cashOutMinor:string};
export type FinanceDashboardTransaction={journalRef:string;postingDate:string;postedAt:string;description:string;postingKind:string;incomeMinor:string;expenseMinor:string;debitMinor:string;creditMinor:string;voucherNumber:string|null;projectLabel:string|null;paymentMode:string|null};
export const isMinor=(v:unknown):v is string=>typeof v==="string"&&/^-?\d+$/.test(v);
export function dashboardMonths(rows:readonly FinanceDashboardMonth[],from:string,to:string,quarterly=false){
 const valid=(s:string)=>/^\d{4}-(0[1-9]|1[0-2])(?:-\d{2})?$/.test(s);
 const parse=(s:string)=>Number(s.slice(0,4))*12+Number(s.slice(5,7))-1;
 const first=valid(from)?parse(from):null,last=valid(to)?parse(to):null;
 const source=new Map(rows.map(r=>[r.month,r]));
 const key=(n:number)=>String(Math.floor(n/12)).padStart(4,"0")+"-"+String(n%12+1).padStart(2,"0");
 // The report API provides at most 12 populated months, so never fill a longer range as if complete.
 const filled=first!==null&&last!==null&&last>=first&&last-first<12?
  Array.from({length:last-first+1},(_,i)=>source.get(key(first+i))??{month:key(first+i),incomeMinor:"0",expenseMinor:"0",cashInMinor:"0",cashOutMinor:"0"}):[...rows];
 const grouped=new Map<string,FinanceDashboardMonth>();
 for(const r of filled){const month=quarterly?r.month.slice(0,4)+"-Q"+Math.ceil(Number(r.month.slice(5))/3):r.month;
  const p=grouped.get(month)??{month,incomeMinor:"0",expenseMinor:"0",cashInMinor:"0",cashOutMinor:"0"};
  for(const k of ["incomeMinor","expenseMinor","cashInMinor","cashOutMinor"] as const)p[k]=(BigInt(p[k])+BigInt(r[k])).toString();
  grouped.set(month,p);
 }
 return [...grouped.values()].map(r=>({...r,netCashMinor:(BigInt(r.cashInMinor)-BigInt(r.cashOutMinor)).toString()}));
}
export function dashboardTransactionAmount(row:FinanceDashboardTransaction){
 const income=BigInt(row.incomeMinor),expense=BigInt(row.expenseMinor);
 if(income!==0n&&expense===0n)return {type:"Income",amountMinor:income.toString()};
 if(expense!==0n&&income===0n)return {type:"Expense",amountMinor:expense.toString()};
 if(income!==0n&&expense!==0n)return {type:"Mixed",amountMinor:null};
 return {type:"Journal",amountMinor:null};
}
export function financeCsvCell(value:unknown){const s=String(value??"").replace(/[\r\n]/g," ").replace(/"/g,'""');return '"'+(/^\s*[=+\-@]/.test(s)?"'"+s:s)+'"';}
