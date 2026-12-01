import {createHmac,timingSafeEqual} from "node:crypto";
const orderPattern=/^order_[A-Za-z0-9]{8,}$/;
const paymentPattern=/^pay_[A-Za-z0-9]{8,}$/;

export function verifyDonationCheckoutSignature(orderId:string,paymentId:string,signature:string,secret:string):boolean{
 if(!orderPattern.test(orderId)||!paymentPattern.test(paymentId)||!/^[a-f0-9]{64}$/i.test(signature)||secret.length<16)return false;
 const expected=createHmac("sha256",secret).update(orderId+"|"+paymentId).digest();
 return timingSafeEqual(expected,Buffer.from(signature,"hex"));
}

export function matchesDonationOrder(order:Record<string,unknown>,attemptId:string,amountMinor:string,externalReference:string|null):boolean{
 return typeof order.id==="string"&&orderPattern.test(order.id)&&
  (!externalReference||externalReference===order.id)&&order.receipt===attemptId.replaceAll("-","")&&
  /^[1-9][0-9]{0,13}$/.test(amountMinor)&&order.amount===Number(amountMinor)&&order.currency==="INR";
}

export function matchesCapturedDonationPayment(order:Record<string,unknown>,payment:Record<string,unknown>,orderId:string,paymentId:string,amountMinor:string):boolean{
 if(!orderPattern.test(orderId)||!paymentPattern.test(paymentId)||!/^[1-9][0-9]{0,13}$/.test(amountMinor))return false;
 const amount=Number(amountMinor);
 return order.id===orderId&&order.status==="paid"&&order.amount===amount&&order.currency==="INR"&&order.amount_paid===amount&&order.amount_due===0&&
  payment.id===paymentId&&payment.order_id===orderId&&payment.status==="captured"&&payment.captured===true&&payment.amount===amount&&payment.currency==="INR";
}
