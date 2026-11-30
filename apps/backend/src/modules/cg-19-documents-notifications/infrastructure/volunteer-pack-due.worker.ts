import {Injectable,Logger,OnModuleInit,OnModuleDestroy} from "@nestjs/common";
import {VolunteerCardService} from "../application/volunteer-card.service";
/** Committed activation is the durable source, never an unverified submission. */
@Injectable()
export class VolunteerPackDueWorker implements OnModuleInit,OnModuleDestroy{
 private readonly log=new Logger(VolunteerPackDueWorker.name);
 private timer:ReturnType<typeof setInterval>|undefined;private busy=false;private stopped=false;private cooldown=new Map<string,number>();
 constructor(private readonly packs:VolunteerCardService){}
 onModuleInit(){this.stopped=false;this.timer=setInterval(()=>void this.tick(),15000);this.timer.unref?.();void this.tick();}
 onModuleDestroy(){this.stopped=true;if(this.timer)clearInterval(this.timer);}
 async tick(){if(this.busy||this.stopped)return;this.busy=true;
  try{for(const [key,until] of this.cooldown)if(until<=Date.now())this.cooldown.delete(key);
   for(const c of await this.packs.automaticCandidates()){if(this.stopped)break;const key=c.realmId+":"+c.volunteerId;if(this.cooldown.has(key))continue;
    try{const p=await this.packs.autoIssueActivated(c.realmId,c.accountId,c.volunteerId);if(p?.status==="UNKNOWN"){this.cooldown.set(key,Date.now()+120000);this.log.warn("Automatic volunteer documents need retry.");}}
    catch{this.cooldown.set(key,Date.now()+120000);this.log.warn("Automatic volunteer documents unavailable; check configuration or eligibility.");}
   }
  }catch{this.log.warn("Volunteer document due check unavailable.");}finally{this.busy=false;}
 }
}
