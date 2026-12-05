import {useEffect,useState} from "react";
import {Pressable,StyleSheet,Text,TextInput,View} from "react-native";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconBuilding,IconClock,IconPlusCircle,IconXCircle} from "../dashboard/dashboard-icons";
import {CG_HEALTH_COLORS,CG_HEALTH_FONT,HealthButton,HealthNotice,HealthSectionCard,cgHealthSharedStyles,useHealthResponsive} from "./native-health-theme";
export type CenterDraft={centerCode:string;displayName:string;centerType:string;
 addressLine:string;stateRef:string;districtRef:string;blockRef:string|null;
 pinCode:string;latitude:number|null;longitude:number|null;timeZone:string;
 publicPhone:string|null;diagnosticLicenseValidThrough:string|null;
 hours:{weekday:number;openLocal:string;closeLocal:string;serviceType:string}[];
 capabilities:string[]};
type Option={value:string;label:string;level:string};
type Props={token:string;value:CenterDraft;onChange:(x:CenterDraft)=>void;
 disabled?:boolean;identityLocked?:boolean};
const types=["HOSPITAL","CLINIC","DIAGNOSTIC_LAB","PHARMACY","NURSING",
 "OTHER","POLYCLINIC","DIAGNOSTIC_CENTER","DENTAL_CLINIC",
 "MEDICAL_LABORATORY","NURSING_HOME","ORTHOPEDIC_CLINIC",
 "HOMEOPATHY_CLINIC","AYURVEDIC_CLINIC"];
const capabilities=["CONSULTATION","DIAGNOSTICS","PHARMACY","NURSING","SURGERY","EMERGENCY"];
const serviceTypes=["GENERAL","CONSULTATION","DIAGNOSTICS","PHARMACY","NURSING"];
const days=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const label=(v:string)=>v.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
export const blankCenter=():CenterDraft=>({
 centerCode:"",displayName:"",centerType:"CLINIC",addressLine:"",stateRef:"",
 districtRef:"",blockRef:null,pinCode:"",latitude:null,longitude:null,
 timeZone:"Asia/Kolkata",publicPhone:null,diagnosticLicenseValidThrough:null,
 hours:[],capabilities:[]});
async function areas(token:string,level:string,parentRef?:string){
 const q=new URLSearchParams({level,...(parentRef?{parentRef}:{})});
 const response=await identityRequest("/api/v1/health-network/geography?"+q,{
  method:"GET",cache:"no-store",headers:{Authorization:"Bearer "+token}});
 if(!response.ok)throw Error("Original healthcare geography unavailable.");
 const value:unknown=await response.json();
 if(!value||typeof value!=="object"||!("options" in value)||
  !Array.isArray(value.options))throw Error("Geography choices could not be verified.");
 return value.options.filter((x:unknown):x is Option=>!!x&&typeof x==="object"&&
  "value" in x&&typeof x.value==="string"&&"label" in x&&
  typeof x.label==="string");
}
export function NativeHealthCenterEditor({token,value,onChange,disabled=false,
 identityLocked=false}:Props){
 const [states,setStates]=useState<Option[]>([]);
 const [districts,setDistricts]=useState<Option[]>([]);
 const [blocks,setBlocks]=useState<Option[]>([]);
 const [error,setError]=useState("");
 useEffect(()=>{
  let live=true;
  void areas(token,"STATE").then(x=>{if(live)setStates(x)})
   .catch(e=>{if(live)setError(e instanceof Error?e.message:"Geography unavailable.")});
  return()=>{live=false};
 },[token]);
 useEffect(()=>{
  let live=true;setDistricts([]);
  if(value.stateRef)void areas(token,"DISTRICT",value.stateRef)
   .then(x=>{if(live)setDistricts(x)})
   .catch(e=>{if(live)setError(e instanceof Error?e.message:"Districts unavailable.")});
  return()=>{live=false};
 },[token,value.stateRef]);
 useEffect(()=>{
  let live=true;setBlocks([]);
  if(value.districtRef)void areas(token,"BLOCK",value.districtRef)
   .then(x=>{if(live)setBlocks(x)})
   .catch(e=>{if(live)setError(e instanceof Error?e.message:"Blocks unavailable.")});
  return()=>{live=false};
 },[token,value.districtRef]);
 const {isTablet}=useHealthResponsive();
 const set=<K extends keyof CenterDraft,>(field:K,v:CenterDraft[K])=>
  onChange({...value,[field]:v});
 const field=(name:string,content:string,update:(x:string)=>void,maxLength=180,
  locked=false)=><View style={styles.area} key={name}>
   <Text style={cgHealthSharedStyles.fieldLabel}>{name}</Text>
   <TextInput style={[cgHealthSharedStyles.input,(disabled||locked)&&styles.lockedInput]} value={content} onChangeText={update}
    placeholderTextColor={CG_HEALTH_COLORS.textLight}
    accessibilityLabel={name} maxLength={maxLength} editable={!disabled&&!locked}/>
  </View>;
 const pick=(title:string,choices:{value:string;label:string}[],current:string,
  change:(id:string)=>void,locked=false,searchable=false)=><View style={styles.area}>
   <NativeCustomDropdown
    label={title}
    options={choices}
    value={current}
    onChange={change}
    disabled={disabled||locked}
    searchable={searchable}
   />
  </View>;
 const options=(x:Option[])=>x.map(o=>({value:o.value,label:o.label}));
 const updateHours=(i:number,delta:Partial<CenterDraft["hours"][number]>)=>
  set("hours",value.hours.map((x,j)=>i===j?{...x,...delta}:x));
 return <View style={styles.wrap}>
  {!!error&&<HealthNotice error text={error}/>}
  <View style={isTablet?styles.gridRow:styles.stack}>
   <View style={isTablet?styles.gridCol:undefined}>{field("Center code",value.centerCode,x=>set("centerCode",x.toUpperCase()),24,identityLocked)}</View>
   <View style={isTablet?styles.gridCol:undefined}>{field("Center name",value.displayName,x=>set("displayName",x),160)}</View>
  </View>
  {pick("Healthcare facility type",types.map(x=>({value:x,label:label(x)})),
   value.centerType,x=>set("centerType",x),identityLocked,true)}
  {field("Address",value.addressLine,x=>set("addressLine",x),500)}
  <View style={isTablet?styles.gridRow:styles.stack}>
   <View style={isTablet?styles.gridCol:undefined}>{pick("State",options(states),value.stateRef,x=>
    onChange({...value,stateRef:x,districtRef:"",blockRef:null}),identityLocked,true)}</View>
   <View style={isTablet?styles.gridCol:undefined}>{pick("District",options(districts),value.districtRef,x=>
    onChange({...value,districtRef:x,blockRef:null}),identityLocked||!value.stateRef,true)}</View>
  </View>
  <View style={isTablet?styles.gridRow:styles.stack}>
   <View style={isTablet?styles.gridCol:undefined}>{pick("Block (optional)",[{value:"",label:"Not specified"},...options(blocks)],
    value.blockRef??"",x=>set("blockRef",x||null),identityLocked||!value.districtRef,true)}</View>
   <View style={isTablet?styles.gridCol:undefined}>{field("PIN code",value.pinCode,x=>set("pinCode",x.replace(/[^0-9]/g,"")),6)}</View>
  </View>
  <View style={isTablet?styles.gridRow:styles.stack}>
   <View style={isTablet?styles.gridCol:undefined}>{field("Time zone",value.timeZone,x=>set("timeZone",x),64)}</View>
   <View style={isTablet?styles.gridCol:undefined}>{field("Public contact (optional)",value.publicPhone??"",
    x=>set("publicPhone",x||null),16)}</View>
  </View>
  <View style={isTablet?styles.gridRow:styles.stack}>
   <View style={isTablet?styles.gridCol:undefined}>{field("Latitude (optional)",value.latitude===null?"":String(value.latitude),
    x=>set("latitude",x.trim()===""?null:Number(x)),15)}</View>
   <View style={isTablet?styles.gridCol:undefined}>{field("Longitude (optional)",value.longitude===null?"":String(value.longitude),
    x=>set("longitude",x.trim()===""?null:Number(x)),15)}</View>
  </View>
  <View style={styles.area}>
   <Text style={cgHealthSharedStyles.fieldLabel}>Declared services</Text>
   <View style={styles.row}>{capabilities.map(x=>{
    const selected=value.capabilities.includes(x);
    return <Pressable key={x} disabled={disabled} accessibilityRole="button"
     accessibilityState={{selected,disabled}}
     onPress={()=>set("capabilities",selected?value.capabilities.filter(k=>k!==x):[...value.capabilities,x])}
     style={[styles.choice,selected&&styles.chosen]}>
     <Text style={[styles.chipText,selected&&styles.chosenText]}>{selected?"✓ ":""}{label(x)}</Text>
    </Pressable>;
   })}</View>
   <Text style={styles.note}>Selected services: {
    value.capabilities.map(label).join(", ")||"None"}</Text>
  </View>
  {value.capabilities.includes("DIAGNOSTICS")&&field(
   "Diagnostic license valid through (YYYY-MM-DD)",
   value.diagnosticLicenseValidThrough??"",
   x=>set("diagnosticLicenseValidThrough",x||null),10)}
  <HealthSectionCard title="Operating hours" icon={<IconClock size={16} color="#FFFFFF"/>}>
   {value.hours.map((h,i)=><View key={i} style={styles.hours}>
    <View style={styles.hoursHead}>
     <View style={styles.hoursTitleWrap}>
      <IconBuilding size={14} color={CG_HEALTH_COLORS.greenPrimary}/>
      <Text style={styles.hoursTitle}>Operating period {i+1}</Text>
     </View>
     <HealthButton label="Remove" variant="danger" disabled={disabled}
      icon={<IconXCircle size={14} color={CG_HEALTH_COLORS.danger}/>}
      onPress={()=>set("hours",value.hours.filter((_,j)=>j!==i))}/>
    </View>
    <View style={isTablet?styles.gridRow:styles.stack}>
     <View style={isTablet?styles.gridCol:undefined}>{pick("Day",days.map((d,j)=>({value:String(j),label:d})),
      String(h.weekday),x=>updateHours(i,{weekday:Number(x)}))}</View>
     <View style={isTablet?styles.gridCol:undefined}>{pick("Service",serviceTypes.map(x=>({value:x,label:label(x)})),
      h.serviceType,x=>updateHours(i,{serviceType:x}))}</View>
    </View>
    <View style={isTablet?styles.gridRow:styles.stack}>
     <View style={isTablet?styles.gridCol:undefined}>{field("Opening time (HH:MM)",h.openLocal,x=>updateHours(i,{openLocal:x}),5)}</View>
     <View style={isTablet?styles.gridCol:undefined}>{field("Closing time (HH:MM)",h.closeLocal,x=>updateHours(i,{closeLocal:x}),5)}</View>
    </View>
   </View>)}
   <HealthButton label="Add operating hours" variant="outline" disabled={disabled||value.hours.length>=42}
    icon={<IconPlusCircle size={15} color={CG_HEALTH_COLORS.greenPrimary}/>}
    onPress={()=>set("hours",[...value.hours,{
     weekday:1,openLocal:"09:00",closeLocal:"17:00",serviceType:"GENERAL"}])}/>
  </HealthSectionCard>
  <HealthNotice text="Details stay pending until the original Foundation provider and center verification process is complete."/>
 </View>;
}
const styles=StyleSheet.create({
 wrap:{gap:12},
 stack:{gap:10},
 gridRow:{flexDirection:"row",gap:10},
 gridCol:{flex:1,minWidth:0},
 area:{gap:6},
 row:{flexDirection:"row",flexWrap:"wrap",gap:8},
 choice:{borderColor:CG_HEALTH_COLORS.border,borderWidth:1,borderRadius:10,
  backgroundColor:CG_HEALTH_COLORS.surface,paddingHorizontal:12,paddingVertical:9,minHeight:42,justifyContent:"center"},
 chosen:{backgroundColor:CG_HEALTH_COLORS.mintBg,borderColor:CG_HEALTH_COLORS.greenPrimary,borderWidth:1.5},
 chipText:{color:CG_HEALTH_COLORS.text,fontSize:12.5,fontWeight:"600",fontFamily:CG_HEALTH_FONT},
 chosenText:{color:CG_HEALTH_COLORS.greenDark,fontWeight:"700"},
 lockedInput:{backgroundColor:CG_HEALTH_COLORS.canvas,opacity:0.78},
 note:{fontSize:12,color:CG_HEALTH_COLORS.textMuted,fontFamily:CG_HEALTH_FONT},
 hours:{borderWidth:1,borderColor:CG_HEALTH_COLORS.border,backgroundColor:CG_HEALTH_COLORS.canvas,padding:12,borderRadius:12,gap:10},
 hoursHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8},
 hoursTitleWrap:{flexDirection:"row",alignItems:"center",gap:6},
 hoursTitle:{fontSize:13.5,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT}
});
