import {Body,Controller,Get,Header,Headers,Post} from "@nestjs/common";
import {DonationStaffEntryService} from "../application/donation-staff-entry.service";

@Controller("api/v1/donations/staff")
export class DonationStaffEntryController{
 constructor(private readonly staff:DonationStaffEntryService){}
 @Get("options") @Header("Cache-Control","private, no-store") options(@Headers("authorization")bearer:string){return this.staff.options(bearer);}
 @Post("lookup") @Header("Cache-Control","private, no-store") lookup(@Headers("authorization")bearer:string,@Body()body:unknown){return this.staff.lookup(bearer,body);}
 @Post("draft") @Header("Cache-Control","private, no-store") create(@Headers("authorization")bearer:string,@Body()body:unknown){return this.staff.create(bearer,body);}
 @Post("payment-link") @Header("Cache-Control","private, no-store") link(@Headers("authorization")bearer:string,@Body()body:unknown){return this.staff.link(bearer,body);}
}
