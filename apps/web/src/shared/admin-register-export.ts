import {financeCsvCell} from "../../../../packages/api-contracts/src/finance-dashboard-preview";

/** Fetch only the authorized filtered register. Never export a partial result silently. */
export async function collectRegisterRows<T>(fetchPage:(offset:number)=>Promise<{rows:T[];nextOffset:number|null}>,limit=2000):Promise<T[]>{
 const rows:T[]=[];let offset=0;
 while(true){const page=await fetchPage(offset);if(!Array.isArray(page.rows))throw Error("Register unavailable.");rows.push(...page.rows);if(rows.length>limit)throw Error("Narrow your filters before exporting more than "+limit+" entries.");if(page.nextOffset===null)return rows;if(!Number.isSafeInteger(page.nextOffset)||page.nextOffset<=offset||page.rows.length===0||rows.length>=limit)throw Error("The full export cannot be confirmed. Narrow the filters and retry.");offset=page.nextOffset;}
}
export function downloadRegisterCsv<T>(filename:string,headers:string[],rows:T[],cells:(row:T)=>unknown[]){
 const output=[headers.map(financeCsvCell).join(","),...rows.map(r=>cells(r).map(financeCsvCell).join(","))].join("\r\n");
 const url=URL.createObjectURL(new Blob(["\uFEFF",output],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
