export type VisibilityValues = {loginDesired:boolean;memberJoinDesired:boolean;volunteerJoinDesired:boolean};
export function confirmedVisibility(value:unknown):value is VisibilityValues {
 if(!value||typeof value!=="object")return false;
 const v=value as Partial<VisibilityValues>;
 return typeof v.loginDesired==="boolean"&&typeof v.memberJoinDesired==="boolean"&&typeof v.volunteerJoinDesired==="boolean";
}
type HomeSource = {kind:string;slug:string;title:string;seoTitle:string;seoDescription:string;canonicalPath:string;version:number;
 sections:readonly {kind:string;order:number;fields:Record<string,unknown>}[];
 assets:readonly {fileRef:string;version:number;role:string;altText:string;order:number}[];
 navigation:unknown};
export function visibilityDraftChanged(previous:unknown,next:VisibilityValues):boolean {
 return confirmedVisibility(previous)&&confirmedVisibility(next)&&
 (previous.loginDesired!==next.loginDesired||previous.memberJoinDesired!==next.memberJoinDesired||previous.volunteerJoinDesired!==next.volunteerJoinDesired);
}
/** Preserve the exact loaded content instead of reconstructing it from the general Home form.
 * The existing CG18 draft endpoint still validates every section, asset, role, version and approval.
 */
export function visibilityDraftContent(source:HomeSource|null,next:VisibilityValues){
 if(!source||source.kind!=="HOME"||source.slug!=="home"||source.canonicalPath!=="/"||
  !Number.isSafeInteger(source.version)||source.version<1||!confirmedVisibility(source.navigation)||
  !confirmedVisibility(next)||!Array.isArray(source.sections)||!source.sections.length||
  !Array.isArray(source.assets))return null;
 return {kind:source.kind,slug:source.slug,title:source.title,seoTitle:source.seoTitle,
  seoDescription:source.seoDescription,canonicalPath:source.canonicalPath,
  sections:source.sections,assets:source.assets,navigation:{loginDesired:next.loginDesired,
   memberJoinDesired:next.memberJoinDesired,volunteerJoinDesired:next.volunteerJoinDesired}};
}
