import {type ComponentRef,useRef,useState} from "react";
import {Linking,Pressable,ScrollView,StyleSheet,Text,View} from "react-native";
type Fields=Record<string,unknown>;
type Page={slug:string;title:string;sections:{kind:string;order:number;fields:Fields}[]};
const text=(v:unknown)=>typeof v==="string"?v:"";
const colors=[["#d98a05","#fffbef","#85510b","#f4e3b4"],["#d91463","#fff4f8","#9d174d","#f6d6e3"],["#079467","#f0fdf6","#116549","#cdeee0"],["#1298c7","#effbff","#18647e","#cceef8"],["#8c42df","#faf5ff","#6c2ca5","#ead9f9"],["#e76b16","#fff7ed","#9a441b","#f8dfc9"]];
export function NativePolicyPage({page,onHome}:{page:Page;onHome:()=>void}){
 const rows=page.sections.filter(s=>s.kind==="RICH_TEXT").sort((a,b)=>a.order-b.order);
 const meta=rows[0]?.fields??{},email=text(meta.policyContactEmail);
 const tone=page.slug==="cookie-policy"?"#70c5ff":page.slug==="copyright-and-intellectual-property"?"#d798f6":page.slug==="disclaimer"?"#ffd383":"#39e5ab";
 const [active,setActive]=useState<number|null>(rows[0]?.order??null);
 const [toc,setToc]=useState(true);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),positions=useRef<Record<number,number>>({});
 const jump=(order:number)=>{setActive(order);setToc(false);requestAnimationFrame(()=>scroll.current?.scrollTo({y:positions.current[order]??0,animated:true}));};
 return <View style={s.root}><View style={s.hero}>
  <Pressable accessibilityRole="link" onPress={onHome}><Text style={s.crumb}>Home › Legal › {page.title}</Text></Pressable>
  <Text style={[s.badge,{color:tone}]}>◈ {text(meta.eyebrow)||"Policies & Legal"}</Text>
  <Text accessibilityRole="header" style={s.heroTitle}>CareGanga</Text><Text style={[s.heroTitle,{color:tone}]}>{page.title}</Text>
  <View style={s.metadata}>{!!text(meta.policyEffectiveDate)&&<View style={s.meta}><Text style={s.metaLabel}>EFFECTIVE DATE</Text><Text style={{color:tone}}>{text(meta.policyEffectiveDate)}</Text></View>}{!!text(meta.policyVersion)&&<View style={s.meta}><Text style={s.metaLabel}>VERSION</Text><Text style={{color:tone}}>{text(meta.policyVersion)}</Text></View>}</View>
 </View>
 <View style={s.contents}><Pressable accessibilityRole="button" accessibilityState={{expanded:toc}} onPress={()=>setToc(v=>!v)} style={s.tocHeader}><Text style={s.tocTitle}>TABLE OF CONTENTS</Text><Text style={s.tocTitle}>{rows.length} sections {toc?"▴":"▾"}</Text></Pressable>
 {toc&&<ScrollView nestedScrollEnabled style={{maxHeight:240}}>{rows.map((r,i)=><Pressable accessibilityRole="button" accessibilityState={{selected:active===r.order}} key={r.order} onPress={()=>jump(r.order)} style={[s.tocRow,active===r.order&&{backgroundColor:colors[i%colors.length][0]}]}><Text style={[s.tocText,active===r.order&&{color:"#fff"}]}>{i+1}. {text(r.fields.heading)}</Text></Pressable>)}</ScrollView>}</View>
 <ScrollView ref={scroll} nestedScrollEnabled style={{maxHeight:560}} contentContainerStyle={s.cards}>
 {rows.map((r,i)=>{const [accent,pale,ink,line]=colors[i%colors.length],open=active===r.order;return <View key={r.order} onLayout={e=>{positions.current[r.order]=e.nativeEvent.layout.y;}} style={[s.card,{backgroundColor:pale,borderColor:line,borderLeftColor:accent}]}><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setActive(open?null:r.order)} style={s.cardHeader}><View style={[s.number,{backgroundColor:accent}]}><Text style={s.numberText}>{String(i+1).padStart(2,"0")}</Text></View><Text style={[s.cardTitle,{color:ink}]}>{i+1}. {text(r.fields.heading).toUpperCase()}</Text><Text style={{color:accent}}>{open?"▴":"▾"}</Text></Pressable>{open&&<View style={s.body}><Text style={s.bodyText}>{text(r.fields.body)}</Text>{Array.isArray(r.fields.highlights)&&r.fields.highlights.filter(v=>typeof v==="string").map((v,j)=><Text key={j} style={s.bodyText}>• {v}</Text>)}</View>}</View>;})}
 </ScrollView>
 {!!(text(meta.policyContactTitle)||text(meta.policyContactBody)||email)&&<View style={s.contact}><Text style={s.contactTitle}>{text(meta.policyContactTitle)}</Text><Text style={s.contactBody}>{text(meta.policyContactBody)}</Text>{!!email&&<Pressable accessibilityRole="link" onPress={()=>{void Linking.openURL("mailto:"+email).catch(()=>{});}}><Text style={{color:tone,marginTop:8}}>{email}</Text></Pressable>}</View>}
 </View>;
}
const s=StyleSheet.create({
 root:{gap:14,backgroundColor:"#fff"},hero:{backgroundColor:"#0b1927",padding:20,gap:8,borderRadius:12},crumb:{color:"#b0bfce",fontSize:12},badge:{fontSize:11,fontWeight:"700",letterSpacing:1,textTransform:"uppercase"},heroTitle:{fontFamily:"serif",fontSize:32,fontWeight:"700",color:"#fff"},metadata:{flexDirection:"row",flexWrap:"wrap",gap:8},meta:{backgroundColor:"#142536",padding:8,borderRadius:6},metaLabel:{fontSize:10,color:"#a6b4c3"},contents:{borderRadius:12,backgroundColor:"#f7f9fc",padding:10},tocHeader:{flexDirection:"row",justifyContent:"space-between",flexWrap:"wrap",gap:6,padding:8},tocTitle:{color:"#475569",fontSize:11,fontWeight:"700"},tocRow:{padding:10,borderRadius:7},tocText:{fontSize:13,color:"#334155"},cards:{gap:10,paddingVertical:2},card:{borderRadius:10,borderWidth:1,borderLeftWidth:4},cardHeader:{flexDirection:"row",alignItems:"center",gap:10,padding:12},number:{width:29,height:29,borderRadius:7,alignItems:"center",justifyContent:"center"},numberText:{fontSize:11,fontWeight:"700",color:"#fff"},cardTitle:{flex:1,fontFamily:"serif",fontWeight:"700",fontSize:15},body:{paddingHorizontal:14,paddingBottom:14,gap:8},bodyText:{fontSize:14,lineHeight:22,color:"#344054"},contact:{backgroundColor:"#102638",padding:18,borderRadius:12},contactTitle:{color:"#fff",fontFamily:"serif",fontWeight:"700",fontSize:18},contactBody:{color:"#c9d6e2",lineHeight:20,marginTop:6}
});
