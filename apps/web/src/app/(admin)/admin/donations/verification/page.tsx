import DonationsPage from "../page";
export const dynamic="force-dynamic";
export const metadata={title:"Donation Payment Verification | CareGanga Foundation",robots:{index:false,follow:false}};
export default function DonationVerificationPage(){return <DonationsPage searchParams={Promise.resolve({view:"verification"})}/>;}
