import {useCallback,useEffect,useRef,useState} from "react";
import {BackHandler,ScrollView,Text,View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import {financeNativeStyles as s,NativeFinanceAction as Action,NativeFinanceCard as Card,
 NativeFinanceField as Field,NativeFinanceOptions as Options,financeNativeRequest as request,
 financeNativeProblem as problem,formatFinanceMoney as money} from "./finance-native-source-kit";
type Claim={claimRef:string;claimNumber:string;category:string;purpose:string;expenseDate:string;
 amountMinor:string;status:string;approvalCaseRef:string|null;payableVoucherNumber:string|null;payoutVoucherNumber:string|null};
type Voucher={voucherRef:string;voucherNumber:string;type:string;totalMinor:string;kind:string|null};
type Cards={total:number;draft:number;pending:number;approved:number;returned:number;rejected:number;claimedMinor:string;approvedMinor:string};
type Pending={key:string;path:string;body:Record<string,unknown>};
const base="/api/finance-accounting/claims";
export function FinanceNativeManagedClaims({token,allowanceMode=false,onExit,onExpired}:{token:string;allowanceMode?:boolean;onExit:()=>void;onExpired:()=>void}){
 const source=allowanceMode?"HR_ALLOWANCE":"ALL";
 const [rows,setRows]=useState<Claim[]>([]),[cards,setCards]=useState<Cards|null>(null);
 const [offset,setOffset]=useState(0),[next,setNext]=useState<number|null>(null);
 const [search,setSearch]=useState(""),[q,setQ]=useState(""),[status,setStatus]=useState("ALL");
 const [loading,setLoading]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [focused,setFocused]=useState<Claim|null>(null),[vouchers,setVouchers]=useState<Voucher[]>([]);
 const [kind,setKind]=useState<"PAYABLE"|"PAYOUT">("PAYABLE"),[selection,setSelection]=useState("");
 const [pending,setPending]=useState<Pending|null>(null),[busy,setBusy]=useState(false);
 const generation=useRef(0),detailGeneration=useRef(0),writeLock=useRef(false);
 const fail=(e:unknown)=>{setError(problem(e));if(e instanceof Error&&e.message==="SESSION_EXPIRED")onExpired();};
 const load=useCallback(async()=>{
  const gen=++generation.current;setLoading(true);setRows([]);setNext(null);setCards(null);setError("");
  const [list,dashboard]=await Promise.allSettled([
   request<{claims:Claim[];nextOffset:number|null}>(token,base+"/managed?"+new URLSearchParams({offset:String(offset),status,q,source})),
   request<{cards:Cards}>(token,base+"/dashboard?source="+source)
  ]);
  if(gen!==generation.current)return;
  if(list.status==="fulfilled"&&Array.isArray(list.value.claims)){setRows(list.value.claims);setNext(list.value.nextOffset);}
  else{const e=list.status==="rejected"?list.reason:Error("UNKNOWN");setError(problem(e));if(e instanceof Error&&e.message==="SESSION_EXPIRED")onExpired();}
  if(dashboard.status==="fulfilled"&&dashboard.value.cards)setCards(dashboard.value.cards);
  else if(dashboard.status==="rejected"){setError(problem(dashboard.reason));if(dashboard.reason instanceof Error&&dashboard.reason.message==="SESSION_EXPIRED")onExpired();}
  setLoading(false);
 },[token,offset,status,q,source,onExpired]);
 useEffect(()=>{void load();return()=>{generation.current++;detailGeneration.current++;};},[load]);
 const close=()=>{if(busy||pending)return;if(focused){detailGeneration.current++;setFocused(null);setVouchers([]);}else onExit();};
 useEffect(()=>{const back=BackHandler.addEventListener("hardwareBackPress",()=>{close();return true;});return()=>back.remove();},[busy,pending,focused,onExit]);
 async function open(row:Claim){
  if(busy||pending)return;const gen=++detailGeneration.current;setFocused(row);setSelection("");setVouchers([]);setError("");
  if(row.status!=="APPROVED")return;
  try{const result=await request<{vouchers:Voucher[]}>(token,base+"/"+row.claimRef+"/eligible-vouchers");
   if(gen===detailGeneration.current&&Array.isArray(result.vouchers))setVouchers(result.vouchers);
  }catch(e){if(gen===detailGeneration.current)fail(e);}
 }
 async function send(path:string,body:Record<string,unknown>){
  if(writeLock.current||busy)return;
  const cmd=pending??{key:Crypto.randomUUID(),path,body};
  if(cmd.path!==path||JSON.stringify(cmd.body)!==JSON.stringify(body))return;
  writeLock.current=true;setBusy(true);setPending(cmd);setError("");setNotice("");
  try{const result=await request<{confirmed?:boolean}>(token,cmd.path,"POST",{...cmd.body,requestKey:cmd.key});
   if(result.confirmed!==true)throw Error("UNKNOWN");
   setPending(null);setFocused(null);setNotice("Confirmed original financial update.");await load();
  }catch(e){
   try{const check=await request<{confirmed?:boolean;status?:string}>(token,base+"/workflow-commands/"+cmd.key);
    if(check.confirmed){setPending(null);setFocused(null);setNotice("Original request confirmed.");await load();return;}
   }catch{/* preserve pending key */}
   fail(e);
  }finally{writeLock.current=false;setBusy(false);}
 }
 return <SafeAreaView style={s.screen} edges={["left","right"]}><View style={s.header}><Action label="Back" secondary disabled={busy||Boolean(pending)} onPress={close}/><Text accessibilityRole="header" style={s.title}>{allowanceMode?"Staff Allowance Requests":"Expense Management"}</Text></View>
 <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
 {error&&<Text accessibilityRole="alert" style={s.alert}>{error}</Text>}{notice&&<Text accessibilityRole="status" style={s.muted}>{notice}</Text>}
 {!focused&&<>
 {cards&&<Card title={allowanceMode?"Staff allowance overview":"Expenses overview"}><View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{[["Total requests",String(cards.total)],["Pending review",String(cards.pending)],["Approved",String(cards.approved)],["Rejected / returned",String(cards.rejected+cards.returned)],["Requested amount",money(cards.claimedMinor)]].map(([k,v])=><View key={k} style={[s.card,{flexBasis:"46%",flexGrow:1}]}><Text style={s.muted}>{k}</Text><Text style={s.heading}>{v}</Text></View>)}</View><Text style={s.muted}>Requests do not constitute verified payments.</Text></Card>}
 <Card title="Advanced Search & Filters"><Field label="Search request" value={search} onChange={v=>setSearch(v.slice(0,80))}/><Options label="Status" value={status} options={["ALL","DRAFT","SUBMITTED","APPROVED","RETURNED","REJECTED"].map(ref=>({ref,label:ref==="SUBMITTED"?"Pending review":ref==="ALL"?"All":ref[0]+ref.slice(1).toLowerCase()}))} onChange={v=>{setOffset(0);setStatus(v);}}/><Action label="Search" onPress={()=>{setOffset(0);setQ(search.trim());}}/><Action label="Reset filters" secondary onPress={()=>{setOffset(0);setStatus("ALL");setSearch("");setQ("");}}/><Action label="Refresh" secondary disabled={loading} onPress={()=>void load()}/></Card>
 <Card title="Request register">{loading?<Text style={s.muted}>Loading requests…</Text>:rows.length?rows.map(r=><View key={r.claimRef} style={s.card}><Text style={s.heading}>{r.claimNumber} · {money(r.amountMinor)}</Text><Text style={s.text}>{r.category} · {r.expenseDate} · {r.status}</Text><Text style={s.muted}>{r.purpose}</Text><Text style={s.text}>Payable: {r.payableVoucherNumber??"Not posted"}</Text><Text style={s.text}>Payout: {r.payoutVoucherNumber??"Not linked"}</Text><Action label="Manage" secondary onPress={()=>void open(r)}/></View>):!error?<Text style={s.muted}>No matching requests.</Text>:null}<View style={s.row}><Action label="Previous" secondary disabled={offset===0||loading} onPress={()=>setOffset(v=>Math.max(0,v-30))}/><Action label="Next" secondary disabled={next===null||loading} onPress={()=>setOffset(next??0)}/></View></Card>
 </>}
 {focused&&<Card title={focused.claimNumber}><Text style={s.heading}>{money(focused.amountMinor)} · {focused.status}</Text><Text style={s.text}>{focused.purpose}</Text><Text style={s.muted}>Approval, payable posting and verified payout remain separate.</Text>
 {focused.status==="SUBMITTED"&&focused.approvalCaseRef&&<Action label="Confirm protected review outcome" disabled={busy||Boolean(pending)} onPress={()=>void send(base+"/"+focused.claimRef+"/reconcile",{caseRef:focused.approvalCaseRef})}/>}
 {focused.status==="APPROVED"&&<><Options label="Financial effect" value={kind} options={[{ref:"PAYABLE",label:"Posted payable"},{ref:"PAYOUT",label:"Verified payout"}]} onChange={v=>{if(!pending&&!busy){setKind(v as "PAYABLE"|"PAYOUT");setSelection("");}}}/><Options label="Eligible original posted vouchers" value={selection} options={vouchers.filter(v=>v.kind===null&&v.type===(kind==="PAYABLE"?"EXPENSE":"PAYMENT")).map(v=>({ref:v.voucherRef,label:v.voucherNumber+" · "+money(v.totalMinor)}))} onChange={v=>{if(!pending&&!busy)setSelection(v);}}/><Action label="Link posted voucher" disabled={!selection||busy||Boolean(pending)} onPress={()=>void send(base+"/"+focused.claimRef+"/link-voucher",{voucherRef:selection,linkKind:kind})}/></>}
 {pending&&<><Text style={s.alert}>Previous result is unconfirmed. Check or retry only the same request.</Text><Action label="Check / retry original request" disabled={busy} onPress={()=>void send(pending.path,pending.body)}/></>}</Card>}
 </ScrollView></SafeAreaView>;
}
