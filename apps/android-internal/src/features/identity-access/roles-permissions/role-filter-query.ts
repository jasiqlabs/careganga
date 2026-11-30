/** Keep the same CG01 list contract as Web. No implicit grants from labels. */
export type RoleOriginFilter={createdBy:string;createdDate:string};
export type CreatorChoice={value:string;label:string};
export const emptyRoleOrigin:RoleOriginFilter={createdBy:"all",createdDate:""};
export function validRoleDate(value:string):boolean{
 if(!value)return true;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<"0001-01-01")return false;
 const date=new Date(value+"T00:00:00Z");
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function roleOriginParams(filter:RoleOriginFilter):Record<string,string>{
 return {createdBy:filter.createdBy,includeCreators:"true",...(filter.createdDate?{createdDate:filter.createdDate}:{})};
}
export function explicitReadKeys(actions:readonly {key:string;assignable:boolean}[]):string[]{
 return actions.filter(a=>a.assignable&&/\.(view|read)$/.test(a.key)).map(a=>a.key);
}
