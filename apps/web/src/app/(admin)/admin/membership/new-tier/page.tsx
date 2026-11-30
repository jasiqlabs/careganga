import MembershipPage from "../page";
export const dynamic="force-dynamic";
export default function NewTierPage(){return <MembershipPage searchParams={Promise.resolve({create:"1"})}/>;}
