/** CG01 account facts are not HR employment facts. Unknown is never a zero. */
export function directoryMetric(value:unknown):number|null{
 return typeof value==="number"&&Number.isSafeInteger(value)&&value>=0?value:null;
}
export function accountDirectoryQuery(search:string,status:string,role:string,offset:number,limit:number):Record<string,string>{
 return {search:search.trim(),status,offset:String(offset),limit:String(limit),...(role&&role!=="all"?{roleRef:role}:{})};
}
export function directoryCsvCell(value:unknown):string{
 let text=value==null?"":String(value);
 if(/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text)||/^[\t\r\n]/.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
}
