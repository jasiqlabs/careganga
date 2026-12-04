/** Presentation validation only; backend still validates accounts, dates and journal posting. */
export type LedgerEntryLine={accountRef:string;debit:string;credit:string};
export function ledgerMinor(v:string):bigint|null{if(v==="")return 0n;if(!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(v))return null;const [r,p=""]=v.split(".");return BigInt(r)*100n+BigInt((p+"00").slice(0,2));}
export function ledgerEntryTotals(lines:readonly LedgerEntryLine[]){
 const totals=lines.reduce((t,l)=>{const d=ledgerMinor(l.debit),cr=ledgerMinor(l.credit);return {debit:t.debit+(d??0n),credit:t.credit+(cr??0n),valid:t.valid&&d!==null&&cr!==null&&((d??0n)>0n)!==((cr??0n)>0n)&&Boolean(l.accountRef)};},{debit:0n,credit:0n,valid:true});
 return {...totals,balanced:lines.length>=2&&lines.length<=40&&totals.valid&&totals.debit>0n&&totals.debit===totals.credit&&totals.debit<=99999999999999n};
}
export function ledgerSimpleLines(amount:string,direction:"debit"|"credit",accounts:readonly string[]=[]):LedgerEntryLine[]|null{
 const m=ledgerMinor(amount);if(m===null||m<=0n)return null;
 return [{accountRef:accounts[0]??"",debit:direction==="debit"?amount:"",credit:direction==="credit"?amount:""},{accountRef:accounts[1]??"",debit:direction==="credit"?amount:"",credit:direction==="debit"?amount:""}];
}
