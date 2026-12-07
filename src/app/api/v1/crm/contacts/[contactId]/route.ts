import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency,releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {contactPatchSchema} from "@/lib/crm/validation";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
export const runtime="nodejs";
export const dynamic="force-dynamic";

const IDEMPOTENCY_KEY_PATTERN=/^[A-Za-z0-9._:-]{8,128}$/;

async function getCrmWorkspaceContext(){
 const context=await getWebsiteWorkspaceContext();
 if(!context)return null;
 if(!hasMinimumWorkspaceRole(context.membership.role,"MEMBER"))return null;
 return context;
}

export async function GET(request:Request,{params}:{params:Promise<{contactId:string}>}){
 const requestId=createRequestId();
 try{
  const {contactId}=await params;
  const bearer=request.headers.get("authorization")?.startsWith("Bearer ")??false;
  let workspaceId:string;
  if(bearer){
   const auth=await authenticateApiKey(request,"crm:read");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getCrmWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   workspaceId=context.workspace.id;
  }
  const contact=await db.contact.findFirst({where:{id:contactId,workspaceId,isDeleted:false},include:{
   leads:{where:{isDeleted:false},select:{id:true,title:true,status:true}},
   deals:{where:{deal:{isDeleted:false}},include:{deal:{select:{id:true,name:true,status:true,value:true,currency:true}}}},
   tags:{include:{tag:true}},
   crmNotes:{select:{id:true,content:true,isPrivate:true,createdAt:true,userId:true}},
   activities:{select:{id:true,type:true,title:true,description:true,status:true,occurredAt:true,userId:true}},
   tasks:{select:{id:true,title:true,type:true,status:true,priority:true,dueAt:true,completedAt:true,assignedToId:true}},
   formSubmissions:{select:{id:true,formId:true,status:true,createdAt:true}},
   _count:{select:{leads:true,deals:true,tags:true,crmNotes:true,activities:true,tasks:true,formSubmissions:true}},
  }});
  if(!contact)return apiErrorResponse("NOT_FOUND","Contact not found.",404,requestId);
  return NextResponse.json({data:contact,request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){return internalApiErrorResponse(requestId);}
}

export async function PATCH(request:Request,{params}:{params:Promise<{contactId:string}>}){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
  const {contactId}=await params;
  const bearer=request.headers.get("authorization")?.startsWith("Bearer ")??false;
  let workspaceId:string;
  let userId:string|null=null;
  if(bearer){
   const auth=await authenticateApiKey(request,"crm:write");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getCrmWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   if(!hasMinimumWorkspaceRole(context.membership.role,"MEMBER"))return apiErrorResponse("FORBIDDEN","Workspace member access is required.",403,requestId);
   workspaceId=context.workspace.id;userId=context.userId;
  }
  const existing=await db.contact.findFirst({where:{id:contactId,workspaceId,isDeleted:false}});
  if(!existing)return apiErrorResponse("NOT_FOUND","Contact not found.",404,requestId);
  let parsedBody:unknown;
  try{parsedBody=await request.json();}catch(e){return apiErrorResponse("VALIDATION_ERROR","A valid JSON request body is required.",400,requestId);}
  const parsed=contactPatchSchema.safeParse(parsedBody);
  if(!parsed.success)return apiErrorResponse("VALIDATION_ERROR","Invalid contact details.",400,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"PATCH",route:`/api/v1/crm/contacts/${contactId}`,requestBody:JSON.stringify(parsedBody)});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  const contact=await db.$transaction(async tx=>{
   const updated=await tx.contact.update({where:{id:contactId},data:{...parsed.data,updatedById:userId}});
   await tx.activityLog.create({data:{workspaceId,userId,action:"contact.updated",entityType:"Contact",entityId:contactId,metadata:{source:bearer?"api_key":"session"}}});
   if(idempotencyRecordId){
    const responseBody={data:{...updated,updatedAt:updated.updatedAt.toISOString()},request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:200,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
   return updated;
  });
  return NextResponse.json({data:contact,request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){
   try{
    await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});
   }catch(_innerE){
    // Preserve the original request failure; the processing lease remains the recovery boundary.
   }
  }
  if(typeof e==="object"&&e!==null&&"code" in e&&e.code==="P2002")return apiErrorResponse("CONFLICT","A contact with this email or phone already exists in the workspace.",409,requestId);
  return internalApiErrorResponse(requestId);
 }
}

export async function DELETE(request:Request,{params}:{params:Promise<{contactId:string}>}){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
  const {contactId}=await params;
  const bearer=request.headers.get("authorization")?.startsWith("Bearer ")??false;
  let workspaceId:string;
  let userId:string|null=null;
  if(bearer){
   const auth=await authenticateApiKey(request,"crm:write");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getCrmWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   if(!hasMinimumWorkspaceRole(context.membership.role,"ADMIN"))return apiErrorResponse("FORBIDDEN","Workspace administrator access is required.",403,requestId);
   workspaceId=context.workspace.id;userId=context.userId;
  }
  const existing=await db.contact.findFirst({where:{id:contactId,workspaceId,isDeleted:false}});
  if(!existing)return apiErrorResponse("NOT_FOUND","Contact not found.",404,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"DELETE",route:`/api/v1/crm/contacts/${contactId}`,requestBody:""});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  await db.$transaction(async tx=>{
   await tx.contact.update({where:{id:contactId},data:{isDeleted:true,deletedAt:new Date()}});
   await tx.activityLog.create({data:{workspaceId,userId,action:"contact.deleted",entityType:"Contact",entityId:contactId,metadata:{source:bearer?"api_key":"session"}}});
   if(idempotencyRecordId){
    const responseBody={data:{success:true},request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:200,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
  });
  return NextResponse.json({data:{success:true},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){
   try{
    await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});
   }catch(e){
    // Preserve the original request failure; the processing lease remains the recovery boundary.
   }
  }
  return internalApiErrorResponse(requestId);
 }
}
