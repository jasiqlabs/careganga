import {BadRequestException} from "@nestjs/common";
import {object,uuid,int,pick,plain} from "./tier-input";
export function parseMemberLifecycle(raw:unknown){
 const x=object(raw,["requestKey","members","action","reason","currentPassword"]);
 if(!Array.isArray(x.members)||x.members.length<1||x.members.length>25)throw new BadRequestException("Select between 1 and 25 members.");
 const members=x.members.map(raw=>{const row=object(raw,["ref","expectedVersion"]);return {ref:uuid(row.ref),expectedVersion:int(row.expectedVersion,1,2147483646,"member revision")};}).sort((a,b)=>a.ref.localeCompare(b.ref));
 if(new Set(members.map(m=>m.ref)).size!==members.length)throw new BadRequestException("Select each member only once.");
 if(typeof x.currentPassword!=="string"||x.currentPassword.length<8||Buffer.byteLength(x.currentPassword)>1024)throw new BadRequestException("Enter your current password.");
 return {requestKey:uuid(x.requestKey),members,action:pick(x.action,["SUSPEND","RESUME","CANCEL"] as const,"membership action"),reason:plain(x.reason,3,500,"reason"),currentPassword:x.currentPassword};
}
export function nextMemberStatus(status:string,action:string){
 if(status==="ACTIVE"&&action==="SUSPEND")return "SUSPENDED";
 if(status==="SUSPENDED"&&action==="RESUME")return "ACTIVE";
 if((status==="ACTIVE"||status==="SUSPENDED")&&action==="CANCEL")return "CANCELLED";
 return null;
}
