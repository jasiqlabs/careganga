import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {verifyDonationCheckoutSignature,matchesDonationOrder,matchesCapturedDonationPayment} from "../src/modules/cg-07-campaigns-donations/domain/donation-order-verification";

const orderId="order_1234567890AB",paymentId="pay_1234567890AB",attemptId="12345678-1234-1234-1234-123456789012",amount="50000",secret="unit-test-secret-not-production";
const signature=createHmac("sha256",secret).update(orderId+"|"+paymentId).digest("hex");
const order={id:orderId,receipt:attemptId.replaceAll("-",""),status:"paid",amount:50000,amount_paid:50000,amount_due:0,currency:"INR"};
const payment={id:paymentId,order_id:orderId,status:"captured",captured:true,amount:50000,currency:"INR"};

test("valid checkout signature binds original order and payment",()=>{
 assert.equal(verifyDonationCheckoutSignature(orderId,paymentId,signature,secret),true);
});
test("tampered checkout signature or merchant secret cannot verify",()=>{
 for(const bad of ["0".repeat(64),"123","x".repeat(64)])assert.equal(verifyDonationCheckoutSignature(orderId,paymentId,bad,secret),false);
 assert.equal(verifyDonationCheckoutSignature(orderId,paymentId,signature,"another-test-secret"),false);
});
test("different order or payment cannot reuse a signature",()=>{
 assert.equal(verifyDonationCheckoutSignature("order_9999999999",paymentId,signature,secret),false);
 assert.equal(verifyDonationCheckoutSignature(orderId,"pay_9999999999",signature,secret),false);
});
test("provider order must bind original receipt, amount, currency and ID",()=>{
 assert.equal(matchesDonationOrder(order,attemptId,amount,orderId),true);
 assert.equal(matchesDonationOrder(order,attemptId,amount,null),true);
 for(const bad of [{receipt:"other"},{amount:49999},{currency:"USD"},{id:"order_9999999999"}])
  assert.equal(matchesDonationOrder({...order,...bad},attemptId,amount,orderId),false);
});
test("only independently captured full matching payment is accepted",()=>{
 assert.equal(matchesCapturedDonationPayment(order,payment,orderId,paymentId,amount),true);
});
test("authorized, failed, pending or wrong-currency payment remains unpaid",()=>{
 for(const bad of [{status:"authorized"},{status:"failed"},{captured:false},{amount:49999},{currency:"USD"},{order_id:"order_9999999999"},{id:"pay_9999999999"}])
  assert.equal(matchesCapturedDonationPayment(order,{...payment,...bad},orderId,paymentId,amount),false);
});
test("unpaid, partial or wrong order readback remains unpaid",()=>{
 for(const bad of [{status:"created"},{status:"attempted"},{amount_paid:0},{amount_due:1},{amount:49999},{currency:"USD"},{id:"order_9999999999"}])
  assert.equal(matchesCapturedDonationPayment({...order,...bad},payment,orderId,paymentId,amount),false);
});
test("malformed amount and order ID fail closed",()=>{
 for(const bad of ["0","NaN","1.00","-1","50000x","9999999999999999999"])
  assert.equal(matchesCapturedDonationPayment(order,payment,orderId,paymentId,bad),false);
 assert.equal(matchesCapturedDonationPayment(order,payment,"plink_1234567890",paymentId,amount),false);
});
