import React from "react";
import {roleAreaChoices,type RoleAreaLevel,type Role} from "./roles-permissions-types";

type Props={
 name:string;setName:(value:string)=>void;description:string;setDescription:(value:string)=>void;
 colorKey:string;setColorKey:(value:string)=>void;colors:readonly {key:string;name:string;hex:string}[];
 areaLevel:RoleAreaLevel;setAreaLevel:(value:RoleAreaLevel)=>void;
 source?:Role;copyCandidates:Role[];copyLoading:boolean;copyError:string;copySearchText:string;setCopySearchText:(value:string)=>void;
 onSelectCopySource:(value:string)=>void;onFindCopySources:(value:string)=>void;saving:boolean;
};
/** Original U08 screenshot field order; use only authorized live role options. */
export function OriginalRoleCreateFields({name,setName,description,setDescription,colorKey,setColorKey,colors,areaLevel,setAreaLevel,source,copyCandidates,copyLoading,copyError,copySearchText,setCopySearchText,onSelectCopySource,onFindCopySources,saving}:Props){
 const candidates=[...copyCandidates,...(source&&!copyCandidates.some(x=>x.roleRef===source.roleRef)?[source]:[])].filter(x=>x.active&&!x.protected);
 return <div className="cg-rp-original-fields">
  <label>Role Name<input required minLength={2} maxLength={80} value={name} onChange={e=>setName(e.target.value)} disabled={saving} placeholder="e.g. Finance Manager"/></label>
  <label>Description<textarea maxLength={350} value={description} onChange={e=>setDescription(e.target.value)} disabled={saving} placeholder="What this role is allowed to do"/></label>
  <label>Copy Permissions From<select value={source?.roleRef??""} disabled={saving||copyLoading} onChange={e=>onSelectCopySource(e.target.value)}><option value="">Start with no permissions</option>{candidates.map(x=><option key={x.roleRef} value={x.roleRef}>{x.name}</option>)}</select></label>
  {copyError&&<p role="alert">{copyError}</p>}
  {(copyCandidates.length>=30||copySearchText)&&<details><summary>Find another role</summary><input aria-label="Role name" value={copySearchText} onChange={e=>setCopySearchText(e.target.value)} maxLength={80}/><button type="button" disabled={saving||copyLoading} onClick={()=>onFindCopySources(copySearchText)}>Find Role</button></details>}
  <label>Area Level<select value={areaLevel} disabled={saving} onChange={e=>setAreaLevel(e.target.value as RoleAreaLevel)}>{roleAreaChoices.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select><small>Users given this role must be assigned to an area at this level.</small></label>
  <div><p className="cg-rp-original-label">Colour</p><div role="radiogroup" aria-label="Role colour" className="cg-rp-original-colours">{colors.map(x=><button key={x.key} type="button" role="radio" aria-checked={colorKey===x.key} aria-label={x.name} title={x.name} disabled={saving} style={{backgroundColor:x.hex}} onClick={()=>setColorKey(x.key)}/>)}</div></div>
 </div>;
}
