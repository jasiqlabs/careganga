import {BadRequestException} from "@nestjs/common";
export const operationOptionKinds={
 projectCategory:{view:"projects.view",manage:"projects.manage",max:80},
 fundingSource:{view:"projects.view",manage:"projects.manage",max:160},
 taskType:{view:"projects.tasks.view",manage:"projects.tasks.manage",max:80},
 visitType:{view:"projects.visits.view",manage:"projects.visits.manage",max:80},
 activityCategory:{view:"projects.activities.view",manage:"projects.activities.manage",max:80},
 activityType:{view:"projects.activities.view",manage:"projects.activities.manage",max:80},
 beneficiaryType:{view:"beneficiaries.view",manage:"beneficiaries.manage",max:60},
 beneficiaryCategory:{view:"beneficiaries.view",manage:"beneficiaries.manage",max:60},
 guardianOccupation:{view:"beneficiaries.view",manage:"beneficiaries.manage",max:160},
 incomeGroup:{view:"beneficiaries.view",manage:"beneficiaries.manage",max:80},
 assistanceType:{view:"beneficiaries.view",manage:"beneficiaries.manage",max:80},
} as const;
export type OperationOptionKind=keyof typeof operationOptionKinds;
export function optionKind(raw:string):OperationOptionKind{
 if(!Object.prototype.hasOwnProperty.call(operationOptionKinds,raw))throw new BadRequestException("Unknown option list.");
 return raw as OperationOptionKind;
}
export function optionLabel(raw:unknown,kind:OperationOptionKind):string{
 if(typeof raw!=="string")throw new BadRequestException("Enter an option name.");
 const label=raw.trim().replace(/ +/g," ");
 if(label.length<2||label.length>operationOptionKinds[kind].max||! /^[\p{L}\p{N}][\p{L}\p{N} .,&()\/+'-]*$/u.test(label))throw new BadRequestException("Enter a valid option name.");
 return label;
}
