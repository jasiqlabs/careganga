import {MembershipTierEditorPage} from "../../../../../features/membership/membership-tier-editor-page";
export const dynamic="force-dynamic";
export const metadata={title:"Edit Subscription Tier | CareGanga Foundation",robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{ref:string}>}){const {ref}=await params;return <MembershipTierEditorPage tierRef={ref}/>;}
