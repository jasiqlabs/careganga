/** Keep the reviewed copy source and revision attached to the actual CG01 command. */
type Source={roleRef:string;revision:number;active:boolean;protected:boolean};
type Data={name:string;description:string;colorKey:string;actionKeys:string[];copySource?:Source|null};
export type RoleCommand={url:string;method:"POST"|"PATCH";body:{name:string;description:string;colorKey:string;actionKeys:string[];expectedRevision?:number}};
export function roleEditorCommand(editor:{mode:"create"|"edit"|"copy";source?:Source},data:Data):RoleCommand|null{
 const source=editor.mode==="edit"?editor.source:data.copySource??undefined;
 if((editor.mode==="edit"&&!source)||(source&&(!source.active||source.protected||!Number.isSafeInteger(source.revision)||source.revision<1||!source.roleRef)))return null;
 const url=editor.mode==="edit"?"roles/"+source!.roleRef:source?"roles/"+source.roleRef+"/copy":"roles";
 return {url,method:editor.mode==="edit"?"PATCH":"POST",body:{name:data.name.trim(),description:data.description.trim(),colorKey:data.colorKey,actionKeys:[...new Set(data.actionKeys)].sort(),...(source?{expectedRevision:source.revision}:{})}};
}
export function roleCommandFingerprint(command:RoleCommand){return JSON.stringify(command);}
export function confirmedRoleOutcome(value:unknown):boolean{
 if(!value||typeof value!=="object")return false;
 const result=value as Record<string,unknown>;
 return typeof result.roleRef==="string"&&result.roleRef.length>0&&typeof result.revision==="number"&&Number.isSafeInteger(result.revision)&&result.revision>0;
}
