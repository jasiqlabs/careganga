/** Non-authoritative voucher preview. Server validates and recalculates before saving. */
export type VoucherPreviewItem={quantity:string;unitRate:string};
export function voucherPreview(items:readonly VoucherPreviewItem[],tax:string,charges:string,taxPercent=""){
 const limit=99999999999999n;
 function minor(value:string,positive=false):bigint|null{
  if(!/^([1-9][0-9]{0,11}|0)(\.[0-9]{1,2})?$/.test(value))return null;
  const [whole,fraction=""]=value.split(".");
  const n=BigInt(whole)*100n+BigInt((fraction+"00").slice(0,2));
  return n>limit||(positive&&n===0n)?null:n;
 }
 const lines=items.map(item=>{
  const qty=Number(item.quantity),rate=minor(item.unitRate,true);
  if(!Number.isSafeInteger(qty)||qty<1||qty>1000000||rate===null)return null;
  const total=BigInt(qty)*rate;return total>limit?null:total;
 });
 const gross=lines.every((v):v is bigint=>v!==null)?lines.reduce((sum,v)=>sum+v,0n):null;
 const basisPoints=taxPercent===""?null:minor(taxPercent);
 const taxMinor=taxPercent===""?minor(tax):gross!==null&&basisPoints!==null&&basisPoints<=10000n?(gross*basisPoints+5000n)/10000n:null;
 const chargesMinor=minor(charges);
 const total=gross!==null&&taxMinor!==null&&chargesMinor!==null?gross+taxMinor+chargesMinor:null;
 const valid=items.length>0&&items.length<=40&&gross!==null&&gross>0n&&total!==null&&total<=limit;
 return {lines,gross,taxMinor,chargesMinor,total:valid?total:null};
}
export function budgetUtilization(used:string,ceiling:string):number|null{
 if(!/^-?\d+$/.test(used)||!/^\d+$/.test(ceiling))return null;
 const c=BigInt(ceiling),u=BigInt(used);if(c<=0n||u<0n)return null;
 const percent=Number(u*10000n/c)/100;
 return Number.isFinite(percent)?percent:null;
}
