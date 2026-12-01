import {useCallback,useEffect,useMemo,useState} from "react";
import {Modal,Pressable,ScrollView,StyleSheet,Switch,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";

async function cmsApi<T>(token:string,path:string,method:"GET"|"PUT"|"POST",body?:Record<string,unknown>):Promise<T>{
 const response=await identityRequest("/api/cms/"+path,{
  method,
  cache:"no-store",
  headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
   ?data.message:"Could not complete team request.";
  throw Object.assign(Error(msg),{status:response.status});
 }
 return data as T;
}

type TeamSource={sourceRef:string;proof:string;name:string;designation:string};
type PageSummary={pageRef:string;kind:string;slug:string;title:string};
type Section={kind:string;order:number;fields:Record<string,unknown>};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
type PageDetail={
 pageRef:string;
 kind:string;
 slug:string;
 version:number;
 revisionRef:string;
 status:string;
 publicationStatus:string;
 title:string;
 seoTitle:string;
 seoDescription:string;
 canonicalPath?:string;
 sections:Section[];
 assets:Asset[];
};

const DESIGNATIONS=[
 "National President","Founder & CEO","Director","Vice President","General Secretary",
 "Treasurer","Executive Trustee","Legal Advisor","Senior Advisor","Head of Healthcare",
 "Block Coordinator","District Programme Coordinator","Program Officer","Field Coordinator",
 "Logistics Manager","HR Specialist","President","Sub-Divisional Coordinator"
] as const;

function classifyTeam(designation:string):"Core Team"|"Team Member"|"Volunteer"{
 const d=designation.toLowerCase();
 if(/president|founder|ceo|director|secretary|treasurer|trustee|advisor|head/.test(d))return "Core Team";
 if(/volunteer/.test(d))return "Volunteer";
 return "Team Member";
}

type DrawerTab="BASIC"|"ADDITIONAL"|"CERTIFICATE"|"PREVIEW";

export function NativeTeamMembersEditor({
 token,
 pages,
 canManage,
 canPublish,
 onReload,
 onBack,
 onExpired
}:{
 token:string;
 pages:PageSummary[];
 canManage:boolean;
 canPublish:boolean;
 onReload:()=>Promise<void>;
 onBack:()=>void;
 onExpired:()=>void;
}){
 const [sources,setSources]=useState<TeamSource[]>([]);
 const [aboutPage,setAboutPage]=useState<PageDetail|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 const [search,setSearch]=useState("");
 const [roleFilter,setRoleFilter]=useState("All Roles");
 const [statusFilter,setStatusFilter]=useState("All Status");
 const [teamFilter,setTeamFilter]=useState("All Teams");

 const [drawer,setDrawer]=useState<{
  sourceRef:string|null;
  name:string;
  designation:string;
  teamDept:"Core Team"|"Team Member"|"Volunteer";
  memberCode:string;
  showOnWebsite:boolean;
  bloodGroup:string;
  endDate:string;
 }|null>(null);
 const [drawerTab,setDrawerTab]=useState<DrawerTab>("BASIC");

 const aboutSummary=useMemo(()=>pages.find(p=>p.kind==="ABOUT"),[pages]);

 const loadData=useCallback(async()=>{
  setLoading(true);
  try{
   const [srcRes,aboutRes]=await Promise.all([
    cmsApi<{sources:TeamSource[]}>(token,"team-sources","GET").catch(()=>({sources:[]})),
    aboutSummary?cmsApi<PageDetail>(token,"pages/"+encodeURIComponent(aboutSummary.pageRef),"GET"):Promise.resolve(null)
   ]);
   setSources(Array.isArray(srcRes.sources)?srcRes.sources:[]);
   setAboutPage(aboutRes);
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:"Could not load team members.");
  }finally{setLoading(false);}
 },[token,aboutSummary,onExpired]);

 useEffect(()=>{void loadData();},[loadData]);

 const publishedRefs=useMemo(()=>{
  const set=new Set<string>();
  const teamSec=aboutPage?.sections.find(s=>s.kind==="TEAM");
  const members=teamSec?.fields?.members;
  if(Array.isArray(members)){
   for(const m of members){
    if(m&&typeof m==="object"&&"sourceRef" in m&&typeof m.sourceRef==="string")set.add(m.sourceRef);
   }
  }
  return set;
 },[aboutPage]);

 const rows=useMemo(()=>{
  const map=new Map<string,TeamSource>();
  for(const s of sources)map.set(s.sourceRef,s);
  const teamSec=aboutPage?.sections.find(s=>s.kind==="TEAM");
  const members=teamSec?.fields?.members;
  if(Array.isArray(members)){
   for(const m of members){
    if(m&&typeof m==="object"&&"sourceRef" in m&&typeof m.sourceRef==="string"&&!map.has(m.sourceRef)){
     const rec=m as Record<string,unknown>;
     map.set(m.sourceRef,{
      sourceRef:m.sourceRef,
      proof:typeof rec.proof==="string"?rec.proof:"",
      name:typeof rec.name==="string"?rec.name:"Team Member",
      designation:typeof rec.designation==="string"?rec.designation:"Team Member"
     });
    }
   }
  }
  return Array.from(map.values()).map((s,idx)=>{
   const teamType=classifyTeam(s.designation);
   const shown=publishedRefs.has(s.sourceRef);
   return {
    ...s,
    index:idx+1,
    teamType,
    shownOnWebsite:shown,
    status:shown?"Active":"Inactive",
    idKind:teamType==="Volunteer"?"Virtual ID":"Member ID",
    code:`CGF/TEAM/${String(idx+1).padStart(4,"0")}`
   };
  });
 },[sources,aboutPage,publishedRefs]);

 const stats=useMemo(()=>({
  total:rows.length,
  core:rows.filter(r=>r.teamType==="Core Team").length,
  staff:rows.filter(r=>r.teamType==="Team Member").length,
  volunteers:rows.filter(r=>r.teamType==="Volunteer").length,
  virtual:rows.filter(r=>r.idKind==="Virtual ID").length,
  inactive:rows.filter(r=>!r.shownOnWebsite).length
 }),[rows]);

 const filtered=useMemo(()=>{
  const q=search.trim().toLowerCase();
  return rows.filter(r=>{
   if(roleFilter!=="All Roles"&&r.designation!==roleFilter)return false;
   if(statusFilter!=="All Status"&&r.status!==statusFilter)return false;
   if(teamFilter!=="All Teams"&&r.teamType!==teamFilter)return false;
   if(!q)return true;
   return r.name.toLowerCase().includes(q)||r.designation.toLowerCase().includes(q)||r.code.toLowerCase().includes(q);
  });
 },[rows,roleFilter,statusFilter,teamFilter,search]);

 async function toggleWebsite(row:(typeof rows)[number],show:boolean){
  if(!aboutPage){setError("About page is not initialized.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   let cur=await cmsApi<PageDetail>(token,"pages/"+encodeURIComponent(aboutPage.pageRef),"GET");
   if(cur.status!=="DRAFT"){
    await cmsApi(token,"pages/"+encodeURIComponent(cur.pageRef)+"/drafts","POST",{});
    cur=await cmsApi<PageDetail>(token,"pages/"+encodeURIComponent(cur.pageRef),"GET");
   }
   const teamSec=cur.sections.find(s=>s.kind==="TEAM");
   const existing=Array.isArray(teamSec?.fields?.members)?(teamSec.fields.members as TeamSource[]):[];
   const nextMembers=show
    ?[...existing.filter(m=>m.sourceRef!==row.sourceRef),{sourceRef:row.sourceRef,proof:row.proof,name:row.name,designation:row.designation}]
    :existing.filter(m=>m.sourceRef!==row.sourceRef);

   const hasTeam=cur.sections.some(s=>s.kind==="TEAM");
   const nextSections=hasTeam
    ?cur.sections.map(s=>s.kind==="TEAM"?{...s,fields:{heading:typeof s.fields.heading==="string"&&s.fields.heading?s.fields.heading:"Our Leadership & Team",members:nextMembers}}:s)
    :[...cur.sections,{kind:"TEAM",order:cur.sections.length,fields:{heading:"Our Leadership & Team",members:nextMembers}}];

   await cmsApi(token,"pages/"+encodeURIComponent(cur.pageRef)+"/draft","PUT",{
    expectedVersion:cur.version,
    requestKey:Crypto.randomUUID(),
    content:{
     kind:cur.kind,
     slug:cur.slug,
     title:cur.title,
     seoTitle:cur.seoTitle,
     seoDescription:cur.seoDescription,
     canonicalPath:cur.canonicalPath||"/about",
     sections:nextSections,
     assets:cur.assets.map(a=>({fileRef:a.fileRef,version:a.version,role:a.role,altText:a.altText,order:a.order}))
    }
   });
   if(canPublish){
    await cmsApi(token,"pages/"+encodeURIComponent(cur.pageRef)+"/submit","POST",{idempotencyKey:Crypto.randomUUID()});
    await cmsApi(token,"pages/"+encodeURIComponent(cur.pageRef)+"/publish","POST",{idempotencyKey:Crypto.randomUUID(),effectiveAt:new Date().toISOString()});
   }
   setNotice(show?`${row.name} shown on /about/team.`:`${row.name} hidden from /about/team.`);
   await onReload();
   await loadData();
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:"Could not update team visibility.");
  }finally{setBusy(false);}
 }

 return (
  <ScrollView style={s.wrap} contentContainerStyle={s.content}>
   <View style={s.topRow}>
    <Pressable style={s.backBtn} onPress={onBack}><Text style={s.backText}>← Back</Text></Pressable>
    {canManage&&<Pressable style={s.btnGreen} onPress={()=>{
     setError("");
     setDrawerTab("BASIC");
     setDrawer({sourceRef:null,name:"",designation:"Program Officer",teamDept:"Team Member",memberCode:"AUTO-CGF",showOnWebsite:true,bloodGroup:"O+",endDate:"Consented"});
    }}><Text style={s.btnGreenText}>+ Add New Member</Text></Pressable>}
   </View>

   <View style={s.headerCard}>
    <Text style={s.h1}>Team Members</Text>
    <Text style={s.sub}>Manage core team, staff members and volunteers shown on /about/team.</Text>
   </View>

   {!!error&&<View style={s.errBox}><Text style={s.errText}>{error}</Text></View>}
   {!!notice&&<View style={s.okBox}><Text style={s.okText}>{notice}</Text></View>}

   <View style={s.kpiGrid}>
    {[
     ["Total Members",stats.total,"#2563EB"],
     ["Core Team",stats.core,"#D97706"],
     ["Team Members",stats.staff,"#16A34A"],
     ["Volunteers",stats.volunteers,"#0D9488"],
     ["With Virtual ID",stats.virtual,"#7C3AED"],
     ["Inactive",stats.inactive,"#DC2626"]
    ].map(([lbl,val,clr])=>(
     <View key={String(lbl)} style={[s.kpiCard,{borderLeftColor:String(clr)}]}>
      <Text style={s.kpiLabel}>{lbl}</Text>
      <Text style={s.kpiVal}>{val}</Text>
     </View>
    ))}
   </View>

   <TextInput style={s.searchInput} value={search} onChangeText={setSearch}
    placeholder="Search by Name, Member ID, or Designation..." placeholderTextColor="#94A3B8"/>

   <View style={{gap:8}}>
    <NativeCustomDropdown label="Role" value={roleFilter} onChange={setRoleFilter}
     options={[{value:"All Roles",label:"All Roles"},...DESIGNATIONS.map(d=>({value:d,label:d}))]}/>
    <NativeCustomDropdown label="Status" value={statusFilter} onChange={setStatusFilter}
     options={[{value:"All Status",label:"All Status"},{value:"Active",label:"Active"},{value:"Inactive",label:"Inactive"}]}/>
    <NativeCustomDropdown label="Team" value={teamFilter} onChange={setTeamFilter}
     options={[{value:"All Teams",label:"All Teams"},{value:"Core Team",label:"Core Team"},{value:"Team Member",label:"Team Member"},{value:"Volunteer",label:"Volunteer"}]}/>
   </View>

   {loading?(
    <View style={s.emptyBox}><Text style={s.emptyText}>Loading consented team members...</Text></View>
   ):filtered.length===0?(
    <View style={s.emptyBox}>
     <Text style={s.emptyTitle}>No consented team members found</Text>
     <Text style={s.emptyText}>Employees with confirmed HR public-bio consent (CG-10) appear here.</Text>
    </View>
   ):(
    filtered.map(r=>(
     <View key={r.sourceRef} style={s.memberCard}>
      <View style={s.memberTop}>
       <View style={s.avatar}><Text style={s.avatarText}>{r.name.charAt(0).toUpperCase()}</Text></View>
       <View style={{flex:1}}>
        <Text style={s.memberName}>{r.name}</Text>
        <Text style={s.memberDesig}>{r.designation} • {r.code}</Text>
       </View>
       <Switch value={r.shownOnWebsite} disabled={!canManage||busy} onValueChange={v=>void toggleWebsite(r,v)}/>
      </View>
      <View style={s.memberFoot}>
       <Text style={[s.badge,r.shownOnWebsite?s.badgeLive:s.badgeHidden]}>{r.status}</Text>
       <Pressable style={s.smBtn} onPress={()=>{
        setDrawerTab("PREVIEW");
        setDrawer({sourceRef:r.sourceRef,name:r.name,designation:r.designation,teamDept:r.teamType,memberCode:r.code,showOnWebsite:r.shownOnWebsite,bloodGroup:"O+",endDate:"Consented"});
       }}><Text style={s.smBtnText}>Preview ID</Text></Pressable>
      </View>
     </View>
    ))
   )}

   <Modal visible={Boolean(drawer)} transparent animationType="slide" onRequestClose={()=>setDrawer(null)}>
    <View style={s.modalBackdrop}>
     <View style={s.modalSheet}>
      <Text style={s.modalTitle}>Add / Edit Team Member</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabRow}>
       {([["BASIC","Basic Info"],["ADDITIONAL","Additional"],["CERTIFICATE","Certificate"],["PREVIEW","Preview"]] as [DrawerTab,string][]).map(([t,lbl])=>(
        <Pressable key={t} style={[s.tab,drawerTab===t&&s.tabActive]} onPress={()=>setDrawerTab(t)}>
         <Text style={[s.tabText,drawerTab===t&&s.tabTextActive]}>{lbl}</Text>
        </Pressable>
       ))}
      </ScrollView>

      <ScrollView style={{marginTop:10}}>
       {drawerTab==="BASIC"&&(
        <>
         <Text style={s.fieldLabel}>Full Name *</Text>
         <TextInput style={s.input} value={drawer?.name??""} onChangeText={t=>setDrawer(d=>d?{...d,name:t}:d)} placeholder="e.g. Rahul Sharma"/>
         <NativeCustomDropdown label="Designation" value={drawer?.designation??"Program Officer"} onChange={v=>setDrawer(d=>d?{...d,designation:v}:d)} options={DESIGNATIONS.map(x=>({value:x,label:x}))}/>
         <View style={s.switchRow}>
          <Text style={s.switchLabel}>Show on Website (/about/team)</Text>
          <Switch value={drawer?.showOnWebsite??true} onValueChange={v=>setDrawer(d=>d?{...d,showOnWebsite:v}:d)}/>
         </View>
        </>
       )}
       {drawerTab==="ADDITIONAL"&&(
        <Text style={s.emptyText}>Additional HR identity fields are managed in CG-10 HR &amp; Payroll for privacy compliance.</Text>
       )}
       {drawerTab==="CERTIFICATE"&&(
        <Text style={s.emptyText}>Official Appointment Certificate &amp; email preferences apply to consented HR records.</Text>
       )}
       {drawerTab==="PREVIEW"&&(
        <View style={s.idPreview}>
         <Text style={s.idOrg}>CAREGANGA FOUNDATION</Text>
         <Text style={s.idName}>{drawer?.name||"Team Member"}</Text>
         <Text style={s.idDesig}>{drawer?.designation}</Text>
         <Text style={s.idCode}>{drawer?.memberCode}</Text>
        </View>
       )}
      </ScrollView>

      <View style={s.modalFooter}>
       <Pressable style={s.btnOutline} onPress={()=>setDrawer(null)}><Text style={s.btnOutlineText}>Cancel</Text></Pressable>
       <Pressable style={s.btnGreen} onPress={()=>{
        if(!drawer?.sourceRef){
         setError("HR public-bio consent (CG-10) is required before publishing a new member to /about/team.");
         setDrawer(null);
         return;
        }
        const row=rows.find(r=>r.sourceRef===drawer.sourceRef);
        setDrawer(null);
        if(row)void toggleWebsite(row,drawer.showOnWebsite);
       }}><Text style={s.btnGreenText}>Save</Text></Pressable>
      </View>
     </View>
    </View>
   </Modal>
  </ScrollView>
 );
}

const s=StyleSheet.create({
 wrap:{flex:1,backgroundColor:"#F8FAFC"},
 content:{padding:14,gap:12,paddingBottom:36},
 topRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
 backBtn:{paddingVertical:7,paddingHorizontal:12,borderRadius:8,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#CBD5E1"},
 backText:{fontSize:13,fontWeight:"600",color:"#0F172A"},
 btnGreen:{backgroundColor:"#16A34A",paddingHorizontal:14,paddingVertical:9,borderRadius:8},
 btnGreenText:{color:"#FFFFFF",fontWeight:"700",fontSize:13},
 btnOutline:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#CBD5E1",paddingHorizontal:12,paddingVertical:9,borderRadius:8},
 btnOutlineText:{color:"#334155",fontWeight:"600",fontSize:13},
 headerCard:{backgroundColor:"#FFFFFF",borderRadius:12,padding:14,borderWidth:1,borderColor:"#E2E8F0"},
 h1:{fontSize:19,fontWeight:"800",color:"#0F172A"},
 sub:{fontSize:12,color:"#64748B",marginTop:2},
 kpiGrid:{flexDirection:"row",flexWrap:"wrap",gap:8},
 kpiCard:{width:"48%",backgroundColor:"#FFFFFF",borderRadius:10,padding:12,borderWidth:1,borderColor:"#E2E8F0",borderLeftWidth:4},
 kpiLabel:{fontSize:11,color:"#64748B",fontWeight:"600"},
 kpiVal:{fontSize:20,fontWeight:"800",color:"#0F172A",marginTop:2},
 searchInput:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:8,paddingHorizontal:12,paddingVertical:9,fontSize:13,color:"#0F172A"},
 emptyBox:{backgroundColor:"#FFFFFF",borderRadius:12,padding:24,borderWidth:1,borderColor:"#E2E8F0",alignItems:"center",gap:4},
 emptyTitle:{fontSize:14,fontWeight:"700",color:"#0F172A"},
 emptyText:{fontSize:12.5,color:"#64748B",textAlign:"center"},
 memberCard:{backgroundColor:"#FFFFFF",borderRadius:12,padding:12,borderWidth:1,borderColor:"#E2E8F0",gap:8},
 memberTop:{flexDirection:"row",alignItems:"center",gap:10},
 avatar:{width:36,height:36,borderRadius:18,backgroundColor:"#DBEAFE",alignItems:"center",justifyContent:"center"},
 avatarText:{fontSize:14,fontWeight:"700",color:"#1D4ED8"},
 memberName:{fontSize:14,fontWeight:"700",color:"#0F172A"},
 memberDesig:{fontSize:12,color:"#64748B"},
 memberFoot:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
 badge:{fontSize:11,fontWeight:"700",paddingHorizontal:8,paddingVertical:2,borderRadius:999},
 badgeLive:{backgroundColor:"#DCFCE7",color:"#15803D"},
 badgeHidden:{backgroundColor:"#F1F5F9",color:"#475569"},
 smBtn:{paddingHorizontal:10,paddingVertical:5,borderRadius:6,backgroundColor:"#F8FAFC",borderWidth:1,borderColor:"#CBD5E1"},
 smBtnText:{fontSize:12,fontWeight:"600",color:"#334155"},
 errBox:{backgroundColor:"#FEF2F2",borderColor:"#FECACA",borderWidth:1,borderRadius:8,padding:10},
 errText:{color:"#B91C1C",fontSize:12,fontWeight:"600"},
 okBox:{backgroundColor:"#F0FDF4",borderColor:"#BBF7D0",borderWidth:1,borderRadius:8,padding:10},
 okText:{color:"#166534",fontSize:12,fontWeight:"600"},
 modalBackdrop:{flex:1,backgroundColor:"rgba(15,23,42,0.5)",justifyContent:"flex-end"},
 modalSheet:{backgroundColor:"#FFFFFF",borderTopLeftRadius:16,borderTopRightRadius:16,padding:16,maxHeight:"88%"},
 modalTitle:{fontSize:17,fontWeight:"700",color:"#0F172A",marginBottom:10},
 tabRow:{gap:8},
 tab:{paddingHorizontal:12,paddingVertical:7,borderRadius:8,backgroundColor:"#F1F5F9"},
 tabActive:{backgroundColor:"#2563EB"},
 tabText:{fontSize:12,fontWeight:"600",color:"#475569"},
 tabTextActive:{color:"#FFFFFF"},
 fieldLabel:{fontSize:12,fontWeight:"600",color:"#334155",marginTop:10,marginBottom:4},
 input:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:10,paddingVertical:8,fontSize:13,color:"#0F172A"},
 switchRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginTop:12},
 switchLabel:{fontSize:13,fontWeight:"600",color:"#334155"},
 idPreview:{backgroundColor:"#1E3A8A",borderRadius:12,padding:16,gap:4,marginTop:8},
 idOrg:{fontSize:11,fontWeight:"800",color:"#93C5FD"},
 idName:{fontSize:16,fontWeight:"700",color:"#FFFFFF"},
 idDesig:{fontSize:12,color:"#DBEAFE"},
 idCode:{fontSize:12,fontWeight:"700",color:"#FDE047"},
 modalFooter:{flexDirection:"row",justifyContent:"flex-end",gap:10,marginTop:14,paddingTop:10,borderTopWidth:1,borderTopColor:"#E2E8F0"}
});
