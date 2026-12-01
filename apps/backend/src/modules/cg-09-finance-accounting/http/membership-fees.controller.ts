import {Body,Controller,Get,Header,Headers,Param,Post,Query,Req,Inject,HttpCode} from "@nestjs/common";
import type {Pool} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {reconcileMembershipWebhook} from "../infrastructure/membership-razorpay";
import {MembershipFeesService} from "../application/membership-fees.service";
@Controller("api/v1/membership/finance")
export class MembershipFeesController{
 constructor(private readonly fees:MembershipFeesService,@Inject(DATABASE)private readonly db:Pool){}
 @Post("razorpay/webhook") @HttpCode(200) @Header("Cache-Control","no-store") webhook(@Req()req:{rawBody?:Buffer},@Headers("x-razorpay-signature")signature:string|undefined){return reconcileMembershipWebhook(this.db,req.rawBody,signature);}
 @Get(":ref/options") @Header("Cache-Control","private, no-store") options(@Headers("authorization")token:string,@Param("ref")ref:string,@Query()q:Record<string,unknown>){return this.fees.options(token,ref,q);}
 @Get(":ref/status") @Header("Cache-Control","private, no-store") status(@Headers("authorization")token:string,@Param("ref")ref:string){return this.fees.status(token,ref);}
 @Post(":ref/record") @Header("Cache-Control","private, no-store") record(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()raw:unknown){return this.fees.record(token,ref,raw);}
 @Post(":ref/refund") @Header("Cache-Control","private, no-store") refund(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()raw:unknown){return this.fees.approveRefund(token,ref,raw);}
}
