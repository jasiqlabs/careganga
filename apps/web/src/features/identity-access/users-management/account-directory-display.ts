import type { CG01AccountList, CG01AccountView } from "@careganga/api-contracts";

/** CG01 account facts are not HR employment facts. Unknown is never a zero. */
export function directoryMetric(value:unknown):number|null{
 return typeof value==="number"&&Number.isSafeInteger(value)&&value>=0?value:null;
}
export function accountDirectoryQuery(search:string,status:string,role:string,offset:number,limit:number,accountRef?:string):Record<string,string>{
 return {search:search.trim(),status,offset:String(offset),limit:String(limit),...(role&&role!=="all"?{roleRef:role}:{}),...(accountRef?{accountRef}:{})};
}
export function directoryCsvCell(value:unknown):string{
 let text=value==null?"":String(value);
 if(/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text)||/^[\t\r\n]/.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
}

export async function collectDirectoryExport(readPage:(offset:number,limit:number)=>Promise<CG01AccountList>,isCurrent:()=>boolean):Promise<CG01AccountView[]|null> {
  const rows:CG01AccountView[] = [];
  const seen = new Set<string>();
  let expected:number|null = null;
  for (let offset = 0; ; offset += 50) {
    if (!isCurrent()) return null;
    const page = await readPage(offset, 50);
    if (!isCurrent()) return null;
    if (!page || !Array.isArray(page.accounts) || !Number.isSafeInteger(page.total) || page.total < 0)
      throw new Error("Account export response is unavailable.");
    if (page.total > 10050) throw new Error("Too many matching accounts. Narrow your search before exporting.");
    if ((expected !== null && page.total !== expected) || page.offset !== offset || page.limit !== 50 ||
        page.accounts.length !== Math.min(50, page.total - offset))
      throw new Error("Account list changed during export. Refresh and try again.");
    expected = page.total;
    for (const row of page.accounts) {
      if (!row || typeof row.accountRef !== "string" || !row.accountRef || seen.has(row.accountRef))
        throw new Error("Account list changed during export. Refresh and try again.");
      seen.add(row.accountRef);
      rows.push(row);
    }
    if (rows.length === expected) return rows;
  }
}
