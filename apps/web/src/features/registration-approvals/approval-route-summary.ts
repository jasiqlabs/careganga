export type ApprovalRoute = {version:number;firstReviewer:string|null;finalReviewer:string;requiresCurrentPassword:boolean};
export type ApprovalStep = {label:string;reviewer:string};

/** Project only the verified active process; never infer archived versions or reviewer stages. */
export function readApprovalRoute(value:unknown):ApprovalRoute|null{
 if(!value||typeof value!=="object"||!("version" in value)||!("firstReviewer" in value)||!("finalReviewer" in value)||!("active" in value)||!("requiresCurrentPassword" in value))return null;
 if(value.active!==true||typeof value.requiresCurrentPassword!=="boolean"||typeof value.version!=="number"||!Number.isSafeInteger(value.version)||value.version<1||
  (value.firstReviewer!==null&&(typeof value.firstReviewer!=="string"||!value.firstReviewer.trim()))||
  typeof value.finalReviewer!=="string"||!value.finalReviewer.trim())return null;
 return {version:value.version,firstReviewer:value.firstReviewer,finalReviewer:value.finalReviewer,requiresCurrentPassword:value.requiresCurrentPassword};
}
export function approvalSteps(route:ApprovalRoute):ApprovalStep[]{
 return [...(route.firstReviewer?[{label:"Initial Review",reviewer:route.firstReviewer}]:[]),
  {label:"Final Approval",reviewer:route.finalReviewer}];
}
