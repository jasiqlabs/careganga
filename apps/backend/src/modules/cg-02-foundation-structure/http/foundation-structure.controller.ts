import { BadRequestException, Body, Controller, Get, Headers, Param, Patch, Post, Query } from "@nestjs/common";
import { FoundationStructureService } from "../application/foundation-structure.service";

@Controller("api/foundation-structure")
export class FoundationStructureController {
  constructor(private readonly service:FoundationStructureService){}
  @Get("profile")
  profile(@Headers("authorization") bearer:string){return this.service.profile(bearer);}
  @Patch("profile")
  saveProfile(@Headers("authorization") bearer:string,@Body() body:unknown){
    return this.service.saveProfile(bearer,body as Parameters<FoundationStructureService["saveProfile"]>[1]);
  }
  @Get("geography")
  areas(@Headers("authorization") bearer:string,@Query("level") level?:string,
    @Query("parent") parent?:string,@Query("search") search?:string,@Query("offset") offset?:string){
    if(offset!==undefined&&!/^(0|[1-9][0-9]{0,4})$/.test(offset))
      throw new BadRequestException("Check geography page");
    return this.service.areas(bearer,level,parent,search??"",offset?Number(offset):0);
  }
  @Post("geography")
  createArea(@Headers("authorization") bearer:string,@Body() body:unknown){
    return this.service.createArea(bearer,body as Parameters<FoundationStructureService["createArea"]>[1]);
  }
  @Patch("geography/:areaRef")
  updateArea(@Headers("authorization") bearer:string,@Param("areaRef") areaRef:string,@Body() body:unknown){
    return this.service.updateArea(bearer,areaRef,body as Parameters<FoundationStructureService["updateArea"]>[2]);
  }
  @Get("history/:entityKind/:entityRef")
  history(@Headers("authorization") bearer:string,@Param("entityKind") kind:string,
    @Param("entityRef") ref:string){return this.service.history(bearer,kind,ref);}
  @Get("export")
  exportPage(@Headers("authorization") bearer:string,@Query("kind") kind?:string,
    @Query("offset") offset?:string){
    if(!kind||offset!==undefined&&!/^(0|[1-9][0-9]{0,4})$/.test(offset))
      throw new BadRequestException("Check Foundation export parameters");
    return this.service.exportPage(bearer,kind,offset?Number(offset):0);
  }
  @Get("departments")
  departments(@Headers("authorization") bearer:string,@Query("search") search?:string,
    @Query("kind") kind?:string,@Query("offset") offset?:string,
    @Query("status") status?:string,@Query("parent") parent?:string,@Query("head") head?:string,
    @Query("from") from?:string,@Query("to") to?:string,@Query("area") area?:string,
    @Query("state") state?:string,@Query("district") district?:string,@Query("branch") branch?:string){
    if(search!==undefined&&typeof search!=="string"||kind!==undefined&&typeof kind!=="string"||
      offset!==undefined&&!/^(0|[1-9][0-9]{0,4})$/.test(offset))
      throw new BadRequestException("Check department filters");
    return this.service.departments(bearer,search??"",kind,offset?Number(offset):0,{status,parent,head,from,to,area,state,district,branch});
  }
  @Post("department-drafts")
  saveDepartmentDraft(@Headers("authorization") bearer:string,@Body() body:unknown){
    return this.service.saveDepartmentDraft(bearer,null,body as Parameters<FoundationStructureService["saveDepartmentDraft"]>[2]);
  }
  @Patch("department-drafts/:draftRef")
  updateDepartmentDraft(@Headers("authorization") bearer:string,@Param("draftRef") ref:string,@Body() body:unknown){
    return this.service.saveDepartmentDraft(bearer,ref,body as Parameters<FoundationStructureService["saveDepartmentDraft"]>[2]);
  }
  @Get("departments/:departmentRef")
  department(@Headers("authorization") bearer:string,@Param("departmentRef") ref:string){
    return this.service.department(bearer,ref);
  }
  @Post("departments")
  createDepartment(@Headers("authorization") bearer:string,@Body() body:unknown){
    return this.service.createDepartment(bearer,body as Parameters<FoundationStructureService["createDepartment"]>[1]);
  }
  @Patch("departments/:departmentRef")
  updateDepartment(@Headers("authorization") bearer:string,@Param("departmentRef") ref:string,@Body() body:unknown){
    return this.service.updateDepartment(bearer,ref,body as Parameters<FoundationStructureService["updateDepartment"]>[2]);
  }
  @Get("departments/:departmentRef/comments")
  departmentComments(@Headers("authorization") bearer:string,@Param("departmentRef") ref:string,@Query("offset") offset?:string){
    if(offset!==undefined&&!/^(0|[1-9][0-9]{0,4})$/.test(offset))throw new BadRequestException("Check the comments page");
    return this.service.departmentComments(bearer,ref,offset?Number(offset):0);
  }
  @Post("departments/:departmentRef/comments")
  addDepartmentComment(@Headers("authorization") bearer:string,@Param("departmentRef") ref:string,@Body() body:unknown){
    return this.service.addDepartmentComment(bearer,ref,body as Parameters<FoundationStructureService["addDepartmentComment"]>[2]);
  }
  @Get("officeholders/options")
  officeholderOptions(@Headers("authorization") bearer:string,@Query("search") search?:string){
    return this.service.officeholderOptions(bearer,search??"");
  }
  @Get("departments/:departmentRef/participants")
  participants(@Headers("authorization") bearer:string,@Param("departmentRef") ref:string){
    return this.service.participants(bearer,ref);
  }
  @Post("departments/:departmentRef/participants/:participationRef/end")
  endParticipant(@Headers("authorization") bearer:string,@Param("departmentRef") dep:string,
    @Param("participationRef") ref:string,@Body() body:unknown){
    if(!body||typeof body!=="object"||Array.isArray(body)||!("requestKey" in body))
      throw new BadRequestException("Check the officeholder change");
    return this.service.endParticipant(bearer,dep,ref,body.requestKey as string);
  }
  @Get("changes/:action/:requestKey")
  change(@Headers("authorization") bearer:string,@Param("action") action:string,
    @Param("requestKey") key:string){
    return this.service.lookupChange(bearer,action,key);
  }
  @Post("departments/:departmentRef/participants")
  addParticipant(@Headers("authorization") bearer:string,@Param("departmentRef") ref:string,@Body() body:unknown){
    return this.service.addParticipant(bearer,ref,body as Parameters<FoundationStructureService["addParticipant"]>[2]);
  }
}