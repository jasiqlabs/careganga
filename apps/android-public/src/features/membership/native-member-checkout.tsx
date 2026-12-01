import {useEffect,useRef,useState} from "react";
import {AppState,Linking,Pressable,Text,View} from "react-native";
import type {CG04MembershipCheckout} from "@careganga/api-contracts";
import {memberInvoke} from "./member-native-api";
export function NativeMemberCheckout({token,applicationRef,onRefresh}:{token:string;applicationRef:string;onRefresh:()=>void}){
 const [state,setState]=useState<CG04MembershipCheckout|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const sequence=useRef(0),running=useRef(false);
 const path="/api/v1/membership/applications/"+applicationRef+"/checkout";
 const check=async(create=false)=>{
  if(running.current)return;running.current=true;const seq=++sequence.current;setBusy(true);setMessage("");
  try{const result=await memberInvoke<CG04MembershipCheckout>(path,create?"POST":"GET",create?{}:undefined,token);if(seq!==sequence.current)return;setState(result);if(result.status==="CAPTURED")onRefresh();}
  catch(e){if(seq===sequence.current){setState(null);setMessage(e instanceof Error?e.message:"Payment outcome uncertain. Do not pay twice.");}}
  finally{running.current=false;if(seq===sequence.current)setBusy(false);}
 };
 useEffect(()=>{void check();const sub=AppState.addEventListener("change",s=>{if(s!=="active"){sequence.current++;setState(null);setBusy(false);}else void check();});return()=>{sequence.current++;sub.remove();};},[applicationRef,token]);
 const open=async()=>{try{const url=new URL(state?.checkoutUrl??"");if(url.protocol!=="https:"||url.hostname!=="rzp.io"||url.username||url.password||url.port||url.hash||url.pathname.length<2)throw Error("Secure checkout link unavailable.");await Linking.openURL(url.toString());}catch(e){setMessage(e instanceof Error?e.message:"Could not open secure checkout.");}};
 const button=(title:string,action:()=>void)=><Pressable accessibilityRole="button" disabled={busy} onPress={action} style={{padding:12,borderRadius:8,borderWidth:1,borderColor:"#b8cfbf",opacity:busy?.5:1}}><Text style={{color:"#174632",fontWeight:"600"}}>{title}</Text></Pressable>;
 return <View style={{gap:8,padding:12,borderWidth:1,borderRadius:12,borderColor:"#d6e2dd"}}><Text style={{fontWeight:"700"}}>Razorpay payment</Text>{!!message&&<Text accessibilityRole="alert">{message}</Text>}
 {state&&<Text>{state.status==="CAPTURED"?"Payment successful. Bank reconciliation and membership approval are separate.":state.status==="LINK_READY"?"Secure checkout ready.":state.status==="NOT_STARTED"||state.status==="CLOSED"?state.available?"You may start a payment.":"Online payment is unavailable. Contact the Foundation.":"Original payment is uncertain. Do not pay twice."}</Text>}
 {state?.available&&["NOT_STARTED","CLOSED"].includes(state.status)&&button("Pay with Razorpay",()=>void check(true))}
 {state?.status==="LINK_READY"&&state.checkoutKind==="ORDER"&&<Text>Continue the original Razorpay checkout on the CareGanga website. Do not start another payment.</Text>}
 {state?.status==="LINK_READY"&&state.checkoutUrl&&button("Open secure checkout",()=>void open())}
 {button(busy?"Checking…":"Refresh payment status",()=>void check())}
 </View>;
}
