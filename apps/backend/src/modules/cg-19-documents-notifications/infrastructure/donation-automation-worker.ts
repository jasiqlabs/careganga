import {Inject,Injectable,Logger,OnModuleDestroy,OnModuleInit} from "@nestjs/common";
import type {Pool} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {DonationOnlineFinanceService} from "../../cg-07-campaigns-donations/application/donation-online-finance.service";
import {DonationReceiptDocumentService} from "../application/donation-receipt-document.service";

type Stage="POST"|"RECEIPT";
type Candidate={root_realm_id:string;donation_id:string};
/** Bounded durable sweeps recover signed payments and already-posted receipts.
 * Database claims coordinate multiple processes. No stored staff credentials. */
@Injectable()
export class DonationAutomationWorker implements OnModuleInit,OnModuleDestroy{
 private timer:ReturnType<typeof setInterval>|null=null;
 private busy=false;
 private stopped=false;
 private readonly log=new Logger(DonationAutomationWorker.name);
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly accounting:DonationOnlineFinanceService,private readonly receipts:DonationReceiptDocumentService){}
 onModuleInit(){
  this.stopped=false;
  this.timer=setInterval(()=>void this.tick(),30000);
  this.timer.unref?.();
  void this.tick();
 }
 onModuleDestroy(){this.stopped=true;if(this.timer)clearInterval(this.timer);this.timer=null;}
 private async candidates(stage:Stage){
  const policy=stage==="POST"?`JOIN LATERAL(SELECT enabled,max_amount_minor FROM cg07_online_posting_policy WHERE root_realm_id=d.root_realm_id ORDER BY version DESC LIMIT 1) p ON p.enabled AND d.amount_minor<=p.max_amount_minor`:"";
  const eligibility=stage==="POST"?`d.source_status='VERIFIED_EXTERNAL' AND NOT EXISTS(SELECT 1 FROM donation_finance_effect f WHERE f.root_realm_id=d.root_realm_id AND f.donation_id=d.id)`:`d.source_status='RECEIVED_POSTED' AND EXISTS(SELECT 1 FROM donation_finance_effect f JOIN journal j ON j.root_realm_id=f.root_realm_id AND j.id=f.journal_id WHERE f.root_realm_id=d.root_realm_id AND f.donation_id=d.id AND f.status='POSTED' AND j.status='POSTED' AND j.source_ref=d.id AND j.immutable_payload_digest=f.immutable_digest AND j.immutable_source_event_key=f.source_event_key) AND NOT EXISTS(SELECT 1 FROM cg19_donation_receipt_document r WHERE r.root_realm_id=d.root_realm_id AND r.donation_id=d.id AND r.status='ISSUED')`;
  return (await this.db.query<Candidate>(`SELECT d.root_realm_id,d.id AS donation_id FROM donation d ${policy}
    LEFT JOIN cg07_donation_automation_attempt w ON w.root_realm_id=d.root_realm_id AND w.donation_id=d.id AND w.stage=$1
    WHERE ${eligibility} AND (w.next_attempt_at IS NULL OR w.next_attempt_at<=now() AND w.last_result<>'DONE')
    AND EXISTS(SELECT 1 FROM donation_payment_attempt a JOIN donation_payment_event e ON e.root_realm_id=a.root_realm_id AND e.attempt_id=a.id AND e.donation_id=a.donation_id AND e.provider=a.provider AND e.merchant_reference=a.merchant_reference
     WHERE a.root_realm_id=d.root_realm_id AND a.donation_id=d.id AND a.method='ONLINE' AND a.provider='razorpay'
     AND e.outcome='SUCCESS' AND e.currency=d.currency AND e.amount_minor=d.amount_minor AND e.signed_verified_at IS NOT NULL AND e.provider_payment_id IS NOT NULL)
    ORDER BY COALESCE(w.next_attempt_at,d.updated_at),d.root_realm_id,d.id LIMIT 10`,[stage])).rows;
 }
 private async process(row:Candidate,stage:Stage){
  const params=[row.root_realm_id,row.donation_id,stage];
  const claim=(await this.db.query<{attempt_count:number}>(`INSERT INTO cg07_donation_automation_attempt(root_realm_id,donation_id,stage,attempt_count,next_attempt_at,last_result)
    VALUES($1,$2,$3,1,now()+interval '5 minutes','CLAIMED')
    ON CONFLICT(root_realm_id,donation_id,stage) DO UPDATE SET attempt_count=cg07_donation_automation_attempt.attempt_count+1,next_attempt_at=now()+interval '5 minutes',last_result='CLAIMED'
    WHERE cg07_donation_automation_attempt.next_attempt_at<=now() AND cg07_donation_automation_attempt.last_result<>'DONE'
    RETURNING attempt_count`,params)).rows[0];
  if(!claim)return;
  let done=false;
  try{
   done=stage==="POST"?await this.accounting.postAutomatically(row.root_realm_id,row.donation_id):
    (await this.receipts.ensurePostedOnline(row.root_realm_id,row.donation_id)).status==="ISSUED";
  }catch{/* Never declare failed or uncertain operations successful. The original manual path remains available. */}
  const seconds=Math.min(3600,60*2**Math.min(claim.attempt_count,6));
  await this.db.query(`UPDATE cg07_donation_automation_attempt SET last_result=$5,next_attempt_at=now()+make_interval(secs=>$6)
   WHERE root_realm_id=$1 AND donation_id=$2 AND stage=$3 AND attempt_count=$4 AND last_result='CLAIMED'`,[...params,claim.attempt_count,done?"DONE":"RETRY",seconds]);
  if(!done&&claim.attempt_count===1)this.log.warn("A verified donation automation step requires retry or staff reconciliation.");
 }
 private async tick(){
  if(this.busy||this.stopped)return;
  this.busy=true;
  try{
   for(const stage of ["POST","RECEIPT"] as const){
    for(const row of await this.candidates(stage)){if(this.stopped)return;await this.process(row,stage);}
   }
  }catch{this.log.warn("Donation automation sweep unavailable; existing donation workflow remains available.");}
  finally{this.busy=false;}
 }
}
