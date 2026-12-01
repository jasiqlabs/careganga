import {Injectable,Logger,OnModuleInit,OnModuleDestroy} from "@nestjs/common";
import {MemberPackService} from "../application/member-pack.service";
/** The committed activation effect is the durable work source. A bounded sweep
 * recovers work after restart and never reissues a revoked credential. */
@Injectable()
export class MemberPackDueWorker implements OnModuleInit,OnModuleDestroy{
 private readonly log=new Logger(MemberPackDueWorker.name);
 private timer:ReturnType<typeof setInterval>|undefined;
 private busy=false;private stopped=false;
 private cooldown=new Map<string,number>();
 constructor(private readonly packs:MemberPackService){}
 onModuleInit(){this.stopped=false;this.timer=setInterval(()=>void this.tick(),15000);this.timer.unref?.();void this.tick();}
 onModuleDestroy(){this.stopped=true;if(this.timer)clearInterval(this.timer);}
 async tick(){
  if(this.busy||this.stopped)return;this.busy=true;
  try{
   for(const [key,until] of this.cooldown)if(until<=Date.now())this.cooldown.delete(key);
   const candidates=await this.packs.automaticCandidates();
   for(const c of candidates){
    if(this.stopped)break;const key=c.realmId+":"+c.termId;
    if(this.cooldown.has(key))continue;
    try{const pack=await this.packs.autoIssueActivated(c.realmId,c.accountId,c.memberId,c.termId);if(pack?.status==="UNKNOWN"){this.cooldown.set(key,Date.now()+120000);this.log.warn("Automatic membership document issuance needs retry.");}}
    catch{this.cooldown.set(key,Date.now()+120000);this.log.warn("Automatic membership document issuance not confirmed; configuration or source may need review.");}
   }
  }catch{this.log.warn("Automatic membership document due check unavailable.");}
  finally{this.busy=false;}
 }
}
