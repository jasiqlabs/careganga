"use client";
import {useState,type ComponentProps} from "react";
import {DonationAdminWorkspace} from "./donation-admin-workspace";
import {StaffDonationEntry} from "./staff-donation-entry";

export function DonationAdminEntry({initialCreate,...props}:ComponentProps<typeof DonationAdminWorkspace>&{initialCreate:boolean}){
 const [create,setCreate]=useState(initialCreate),[proof,setProof]=useState("");
 if(create&&props.canRecord)return <StaffDonationEntry onManual={value=>{setProof(value);setCreate(false);}}/>;
 return <DonationAdminWorkspace {...props} initialProof={proof}/>;
}
