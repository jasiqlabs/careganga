"use client";
import {useState,type ComponentProps} from "react";
import {DonationAdminWorkspace} from "./donation-admin-workspace";
import {StaffDonationEntry,type StaffManualMethod} from "./staff-donation-entry";

export function DonationAdminEntry({initialCreate,actor,financeOnly=false,...props}:ComponentProps<typeof DonationAdminWorkspace>&{initialCreate:boolean;actor?:{displayName:string;roleName:string}}){
 const [create,setCreate]=useState(initialCreate),[proof,setProof]=useState(""),[manualMethod,setManualMethod]=useState<StaffManualMethod>("CASH");
 if(create&&props.canRecord)return <StaffDonationEntry actor={actor} canBank={props.canBank} canAttachProof={props.canAttachProof} onManual={(value,method)=>{if(method!=="CASH"&&!props.canBank)return;setProof(value);setManualMethod(method);setCreate(false);}}/>;
 return <DonationAdminWorkspace {...props} financeOnly={financeOnly||!!proof} initialProof={proof} initialManualMethod={manualMethod}/>;
}
