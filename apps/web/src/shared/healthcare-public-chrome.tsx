import type {ReactNode} from "react";
import {cookies} from "next/headers";
import {CmsSiteHeader} from "../features/cms-public-content/cms-site-header";
import {SiteFooter} from "../features/cms-public-content/cms-public-page";
import {publishedCmsNavigation,publishedCmsPage} from "../features/cms-public-content/cms-public-source";

async function resolvePatientHeaderUser():Promise<{name:string;href:string}|null>{
 try{
  const token=(await cookies()).get("cg_patient_session")?.value;
  const backend=process.env.BACKEND_URL;
  if(!token||!backend)return null;
  const me=await fetch(`${backend.replace(/\/+$/,"")}/patients/me`,{
   cache:"no-store",
   headers:{Authorization:`Bearer ${token}`},
   signal:AbortSignal.timeout(4000)
  });
  if(me.ok){
   const data=(await me.json().catch(()=>null)) as {firstName?:string;lastName?:string}|null;
   const fullName=[data?.firstName,data?.lastName].filter(Boolean).join(" ").trim();
   return {name:fullName||"Patient Portal",href:"/patients/me"};
  }
  if(me.status===404){
   const status=await fetch(`${backend.replace(/\/+$/,"")}/patients/mobile/status`,{
    cache:"no-store",
    headers:{Authorization:`Bearer ${token}`},
    signal:AbortSignal.timeout(4000)
   });
   if(status.ok)return {name:"Patient Portal",href:"/patients/me"};
  }
 }catch{}
 return null;
}

/** Public healthcare pages reuse the published CareGanga website identity.
 * Anonymous CMS navigation never receives patient or staff private details. */
export async function HealthcarePublicChrome({children}:{children:ReactNode}){
 const [navigation,home,patientUser]=await Promise.all([
  publishedCmsNavigation(),publishedCmsPage("home"),resolvePatientHeaderUser()
 ]);
 const footer=home.state==="PUBLISHED"?
  home.page.sections.find(section=>section.kind==="SITE_FOOTER")?.fields:null;
 return <div className="cg-site cg-health-public-chrome">
  <CmsSiteHeader navigation={navigation} initialPatientUser={patientUser} contact={{
   address:typeof footer?.address==="string"?footer.address:undefined,
   phone:typeof footer?.phone==="string"?footer.phone:undefined,
   email:typeof footer?.email==="string"?footer.email:undefined,
    whatsappNumber:typeof footer?.whatsappNumber==="string"?footer.whatsappNumber:undefined
  }}/>
  {children}
  <SiteFooter data={footer??{}} navigation={navigation}/>
 </div>;
}
