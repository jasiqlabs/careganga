import Link from "next/link";
type RecordMap=Record<string,unknown>;
const obj=(x:unknown):RecordMap=>x&&typeof x==="object"&&!Array.isArray(x)?x as RecordMap:{};
const val=(x:unknown)=>typeof x==="string"&&x.trim()?x:"—";
const cash=(x:unknown)=>{try{if(typeof x!=="string")return "Unavailable";const n=BigInt(x),a=n<0n?-n:n;return (n<0n?"−":"")+"₹"+(a/100n).toLocaleString("en-IN")+"."+(a%100n).toString().padStart(2,"0");}catch{return "Unavailable";}};
function DetailFields({title,fields}:{title:string;fields:[string,string][]}){return <section className="cg-fin-rail-card"><h3>{title}</h3><dl>{fields.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>;}
/** Read-only source revision. All changes still use the protected voucher register workflows. */
export function FinanceVoucherDetailPage({raw}:{raw:unknown}){
 const d=obj(raw),h=obj(d.header),m=obj(h.details),e=obj(h.preparedByEmployee),rows=Array.isArray(d.lines)?d.lines.map(obj):[];
 if(typeof d.voucherNumber!=="string"||!d.header||!Array.isArray(d.lines))return <section className="cg-fin-card"><h1>Voucher Details</h1><p role="alert">The original voucher revision could not be verified.</p><Link href="/admin/finance/vouchers">Back to Vouchers</Link></section>;
 return <section className="cg-fin-manual cg-voucher-detail-page"><div className="cg-fin-toolbar"><div><h1>Voucher Details</h1><p>{d.voucherNumber} · {val(d.status)}</p></div><Link href="/admin/finance/vouchers">Back to Vouchers</Link></div><div className="cg-fin-invoice-layout"><div className="cg-fin-register-main">
 <div className="cg-voucher-detail-grid">
 <DetailFields title="Voucher Information" fields={[["Voucher number",d.voucherNumber],["Type",val(h.type)],["Posting date",val(h.postingDate)],["Status",val(d.status)]]}/>
 <DetailFields title="Employee / Created By" fields={[["Employee",val(e.name)],["Employee ID",val(e.employeeCode)],["Department",val(e.department)],["Designation",val(e.designation)]]}/>
 <DetailFields title="Project / ITPA Code" fields={[["Project",val(h.projectLabel)],["Project code",val(h.projectCode)]]}/>
 <DetailFields title="Vendor / Payee Details" fields={[["Payee",val(h.payeeName)],["Vendor type",val(m.vendorType)],["GSTIN",val(m.gstNumber)],["Address",val(m.vendorAddress)]]}/>
 <DetailFields title="Reference Details" fields={[["Reference number",val(m.referenceNumber)],["Invoice number",val(m.invoiceNumber)],["Reference date",val(m.referenceDate)]]}/>
 <DetailFields title="Purpose / Description" fields={[["Purpose",val(h.purpose)],["Remarks",val(m.remarks)]]}/>
 </div><div className="cg-fin-table-wrap"><h3>Item Details</h3><table className="cg-fin-table"><thead><tr><th>Description</th><th>Quantity</th><th>Unit</th><th>Rate</th><th>Amount</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}><td>{val(r.description)}</td><td>{typeof r.quantity==="number"?r.quantity:val(r.quantity)}</td><td>{val(r.unit)}</td><td>{cash(r.unitRateMinor)}</td><td>{cash(r.lineTotalMinor)}</td></tr>)}</tbody></table></div></div>
 <aside className="cg-fin-invoice-side"><DetailFields title="Amount Summary" fields={[["Subtotal",cash(d.grossMinor)],["Tax",cash(d.taxMinor)],["Tax percentage",val(m.taxPercent)],["Other charges",cash(d.chargesMinor)],["Total",cash(d.totalMinor)]]}/><section className="cg-fin-rail-card"><h3>Approval & Payment</h3><p>This page displays the original saved revision. Use the voucher register for permitted editing, submission, payment verification and posting.</p><Link href="/admin/finance/vouchers">Open voucher register</Link></section></aside></div></section>;
}
