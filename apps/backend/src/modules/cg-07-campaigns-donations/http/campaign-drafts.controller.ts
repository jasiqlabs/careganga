import {Body,Controller,Get,Headers,Param,Patch,Post,Query} from "@nestjs/common";
import {CampaignDraftsService} from "../application/campaign-drafts.service";
/** Original A12–A15: authenticated campaign draft, lifecycle and publication routes. */
@Controller("api/v1/campaigns")
export class CampaignDraftsController{
 constructor(private readonly campaigns:CampaignDraftsService){}
 @Get() list(@Headers("authorization")token:string,@Query()query:Record<string,unknown>){return this.campaigns.list(token,query);}
 @Get("options") options(@Headers("authorization")token:string,@Query()query:Record<string,unknown>){return this.campaigns.options(token,query);}
 @Post() create(@Headers("authorization")token:string,@Body()body:unknown){return this.campaigns.create(token,body);}
 @Post(":ref/publication") publication(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.campaigns.publication(token,ref,body);}
 @Post(":ref/lifecycle") lifecycle(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.campaigns.lifecycle(token,ref,body);}
  @Get(":ref") detail(@Headers("authorization")token:string,@Param("ref")ref:string){return this.campaigns.detail(token,ref);}
 @Patch(":ref/draft") save(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.campaigns.save(token,ref,body);}
}
