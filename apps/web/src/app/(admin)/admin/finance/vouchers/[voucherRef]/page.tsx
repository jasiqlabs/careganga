import {notFound} from "next/navigation";
import {VoucherPageContent} from "../voucher-page-content";
export const dynamic="force-dynamic";
export default async function VoucherDetailsPage({params}:{params:Promise<{voucherRef:string}>}){const {voucherRef}=await params;if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(voucherRef))notFound();return <VoucherPageContent voucherRef={voucherRef}/>;}
