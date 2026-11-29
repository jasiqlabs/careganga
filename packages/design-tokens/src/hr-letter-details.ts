export type HrLetterDetails={subject:string;area:string;district:string;state:string;address:string;effectiveFrom:string;validUntil:string;terms:string;remarks?:string};
export const emptyHrLetterDetails:HrLetterDetails={subject:"",area:"",district:"",state:"",address:"",effectiveFrom:"",validUntil:"",terms:""};
import {hrDateValid} from "./hr-document-register";
export type HrLetterDetailsSnapshot=Omit<HrLetterDetails,"effectiveFrom"|"validUntil">&{effectiveFrom:string|null;validUntil:string|null};
const validDate=(v:string)=>/^20\d{2}-/.test(v)&&hrDateValid(v);
export function hrLetterDetailsValid(v:HrLetterDetails){
 const limits={subject:160,area:100,district:100,state:100,address:300,terms:1200,remarks:600} as const;
 for(const key of Object.keys(limits) as (keyof typeof limits)[]){
  const value=v[key]??"";
  if(value.length>limits[key]||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)||/<[\s/]*[a-z][^>]*>/i.test(value)||value.split(/\r?\n/).some(line=>line.startsWith("[card-fields] "))||(!["address","terms","remarks"].includes(key)&&/[\r\n]/.test(value)))return false;
 }
 return !!v.subject.trim()&&(!v.effectiveFrom||validDate(v.effectiveFrom))&&(!v.validUntil||validDate(v.validUntil)&&!!v.effectiveFrom&&v.validUntil>=v.effectiveFrom);
}
export function hrFinancialYear(date:string){
 if(!hrDateValid(date))return "—";
 const y=Number(date.slice(0,4))-(Number(date.slice(5,7))<4?1:0);
 return y+"–"+String(y+1).slice(-2);
}
export function hrLetterFacts(v:Partial<HrLetterDetailsSnapshot>):[string,string][]{
 const fields=[["Subject",v.subject],["Block / area",v.area],["District",v.district],["State",v.state],["Correspondence address",v.address],["Effective from",v.effectiveFrom],["Valid until",v.validUntil],["Remarks",v.remarks]];
 return fields.flatMap(([label,value])=>typeof label==="string"&&typeof value==="string"&&value.trim()?[[label,value] as [string,string]]:[]);
}
