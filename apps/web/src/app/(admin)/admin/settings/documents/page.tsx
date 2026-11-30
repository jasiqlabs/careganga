import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {FoundationAdminNav} from "../../../../../shared/foundation-admin-nav";
import {MemberDocumentManager} from "../../../../../features/membership/member-document-manager";
import {AccessDeniedView} from "../../../../../shared/access-denied-view";
import {UnavailablePage} from "../../../../../shared/unavailable-page";
export const dynamic="force-dynamic";
export const metadata={title:"Document Settings | CareGanga Foundation",robots:{index:false,follow:false}};

export default async function DocumentSettingsPage(){
 const token=(await cookies()).get("cg_staff_session")?.value;
 if(!token)redirect("/admin/login");
 try{
  const base=process.env.BACKEND_URL;if(!base)throw Error("Unavailable");
  const headers={Authorization:"Bearer "+token};
  const [me,rights]=await Promise.all([
   fetch(new URL("/api/identity/me",base),{headers,cache:"no-store",signal:AbortSignal.timeout(8000)}),
   fetch(new URL("/api/access/effective",base),{headers,cache:"no-store",signal:AbortSignal.timeout(8000)})
  ]);
  if(me.status===401||rights.status===401)redirect("/admin/login");
  if(rights.status===403)return <AccessDeniedView reason="Document settings require authorized Foundation document access."/>;
  if(!me.ok||!rights.ok)throw Error("Unavailable");
  const actor=await me.json(),access=await rights.json();
  if(typeof actor?.displayName!=="string"||typeof actor?.roleName!=="string"||!Array.isArray(access?.actions))throw Error("Unavailable");
  const actions=(access.actions as unknown[]).filter((x):x is {key:string}=>!!x&&typeof x==="object"&&"key" in x&&typeof x.key==="string").map(x=>x.key);
  if(!actions.includes("membership.documents.issue"))return <AccessDeniedView reason="Document settings require authorized Foundation document access."/>;
  return <div className="shell"><FoundationAdminNav active="documentSettings" initialActions={actions} displayName={actor.displayName} roleName={actor.roleName} canViewRoles={actions.includes("roles.view")} canViewAccounts={actions.includes("accounts.view")||(actions.includes("accounts.create")&&actions.includes("roles.assign"))}/>
   <main className="workspace"><div className="cg04-admin" style={{maxWidth:"none",width:"100%"}}><MemberDocumentManager mode="settings"/></div></main>
  </div>;
 }catch(error){
  if(error&&typeof error==="object"&&"digest" in error&&typeof error.digest==="string"&&error.digest.startsWith("NEXT_REDIRECT"))throw error;
  return <UnavailablePage title="Document settings unavailable" description="Protected document configuration remains hidden until your access is verified." linkLabel="Return to dashboard"/>;
 }
}
