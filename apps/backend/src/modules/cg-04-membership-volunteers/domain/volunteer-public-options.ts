import {invalid} from "./tier-input";
type Area={value:string;label:string};
type Match={stateRef:string;districtRef:string;state:string;district:string};
export function parseVolunteerPostalPin(raw:unknown):string{
 if(typeof raw!=="string"||!/^[1-9][0-9]{5}$/.test(raw))return invalid("pinCode","Enter a six-digit Indian PIN.");
 return raw;
}
const normalize=(x:string)=>x.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g,"");
/** External postal labels are hints, not authoritative IDs. Ambiguous results remain manual choices. */
export async function matchVolunteerPostalAreas(raw:unknown,states:Area[],districts:(state:string)=>Promise<Area[]>):Promise<Match[]>{
 if(!Array.isArray(raw)||!raw[0]||typeof raw[0]!=="object"||raw[0].Status!=="Success"||!Array.isArray(raw[0].PostOffice))return [];
 const result=new Map<string,Match>(),cached=new Map<string,Area[]>();
 for(const p of raw[0].PostOffice.slice(0,100)){
  if(!p||typeof p.State!=="string"||typeof p.District!=="string")continue;
  const state=states.filter(s=>normalize(s.label)===normalize(p.State));if(state.length!==1)continue;
  const s=state[0];let options=cached.get(s.value);if(!options){options=await districts(s.value);cached.set(s.value,options);}
  const found=options.filter(d=>normalize(d.label)===normalize(p.District));if(found.length!==1)continue;
  const d=found[0];result.set(s.value+":"+d.value,{stateRef:s.value,districtRef:d.value,state:s.label,district:d.label});
 }
 return [...result.values()];
}
