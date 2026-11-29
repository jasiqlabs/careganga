import {hrCardVisibleFields} from "./hr-letter-format";
export type CardPreviewSubject={reference:string;label:string;designation:string;branch:string};
export function hrCardPreview(person:CardPreviewSubject,body:string,issueDate:string,expiry:string){
 const visible=hrCardVisibleFields(body);
 const fields=[{label:"Employee",value:person.reference},...(visible.includes("branch")?[{label:"Branch",value:person.branch}]:[]),...(visible.includes("issueDate")?[{label:"Issue date",value:issueDate||"Not selected"}]:[]),{label:"Valid until",value:expiry||"Not selected"}];
 return {name:person.label,designation:visible.includes("designation")?person.designation:null,fields,format:"CR80 (54 × 85.60 mm, portrait)",verification:"QR withheld until protected issuance",portrait:"Approved enrollment portrait included in the private PDF",status:"DRAFT — NOT VALID"};
}
