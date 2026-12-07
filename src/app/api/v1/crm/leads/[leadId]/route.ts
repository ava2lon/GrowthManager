import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency,releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {leadPatchSchema} from "@/lib/crm/validation";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {Prisma} from "@prisma/client";
export const runtime="nodejs";
export const dynamic="force-dynamic";

const IDEMPOTENCY_KEY_PATTERN=/^[A-Za-z0-9._:-]{8,128}$/;

async function getCrmWorkspaceContext(){
 const context=await getWebsiteWorkspaceContext();
 if(!context)return null;
 if(!hasMinimumWorkspaceRole(context.membership.role,"MEMBER"))return null;
 return context;
}

export async function GET(request:Request,{params}:{params:Promise<{leadId:string}>}){
 const requestId=createRequestId();
 try{
  const {leadId}=await params;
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
  const lead=await db.lead.findFirst({where:{id:leadId,workspaceId,isDeleted:false},include:{
    source:{select:{id:true,name:true,type:true}},
    contact:{select:{id:true,firstName:true,lastName:true,email:true,companyName:true}},
    assignedTo:{select:{id:true,name:true,email:true}},
    activities:{orderBy:{occurredAt:"desc"},take:50},
    assignments:{orderBy:{assignedAt:"desc"},take:20,include:{fromUser:{select:{id:true,name:true}},toUser:{select:{id:true,name:true}}}},
    formSubmissions:{orderBy:{createdAt:"desc"},take:20},
  }});
  if(!lead)return apiErrorResponse("NOT_FOUND","Lead not found.",404,requestId);
  return NextResponse.json({data:lead,request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(_e){return internalApiErrorResponse(requestId);}
}

export async function PATCH(request:Request,{params}:{params:Promise<{leadId:string}>}){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
  const {leadId}=await params;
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
  const existing=await db.lead.findFirst({where:{id:leadId,workspaceId,isDeleted:false}});
  if(!existing)return apiErrorResponse("NOT_FOUND","Lead not found.",404,requestId);
  let parsedBody:unknown;
  try{parsedBody=await request.json();}catch(_e){return apiErrorResponse("VALIDATION_ERROR","A valid JSON request body is required.",400,requestId);}
  const parsed=leadPatchSchema.safeParse(parsedBody);
  if(!parsed.success)return apiErrorResponse("VALIDATION_ERROR","Invalid lead details.",400,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"PATCH",route:`/api/v1/crm/leads/${leadId}`,requestBody:JSON.stringify(parsedBody)});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  const leadData = {...parsed.data, metadata: parsed.data.metadata as Prisma.InputJsonValue | undefined};
  const lead=await db.$transaction(async tx=>{
   const updated=await tx.lead.update({where:{id:leadId},data:{...leadData,updatedById:userId}});
   await tx.activityLog.create({data:{workspaceId,userId,action:"lead.updated",entityType:"Lead",entityId:leadId,metadata:{source:bearer?"api_key":"session"}}});
   await tx.leadActivity.create({data:{leadId,workspaceId,userId,type:"NOTE",title:"Lead updated",description:"Lead details were updated",occurredAt:new Date()}});
   if(parsed.data.assignedToId && parsed.data.assignedToId !== existing.assignedToId){
    await tx.leadAssignment.create({data:{leadId,workspaceId,fromUserId:existing.assignedToId,toUserId:parsed.data.assignedToId,reason:"Reassigned via API"}});
   }
   if(idempotencyRecordId){
    const responseBody={data:{...updated,updatedAt:updated.updatedAt.toISOString()},request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:200,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
   return updated;
  });
  return NextResponse.json({data:lead,request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){
   try{
    await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});
   }catch(_innerE){
    // Preserve the original request failure; the processing lease remains the recovery boundary.
   }
  }
  if(typeof e==="object"&&e!==null&&"code" in e&&e.code==="P2002")return apiErrorResponse("CONFLICT","A lead with this email or phone already exists in the workspace.",409,requestId);
  return internalApiErrorResponse(requestId);
 }
}

export async function DELETE(request:Request,{params}:{params:Promise<{leadId:string}>}){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
  const {leadId}=await params;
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
  const existing=await db.lead.findFirst({where:{id:leadId,workspaceId,isDeleted:false}});
  if(!existing)return apiErrorResponse("NOT_FOUND","Lead not found.",404,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"DELETE",route:`/api/v1/crm/leads/${leadId}`,requestBody:""});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  await db.$transaction(async tx=>{
   await tx.lead.update({where:{id:leadId},data:{isDeleted:true,deletedAt:new Date()}});
   await tx.activityLog.create({data:{workspaceId,userId,action:"lead.deleted",entityType:"Lead",entityId:leadId,metadata:{source:bearer?"api_key":"session"}}});
   if(idempotencyRecordId){
    const responseBody={data:{success:true},request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:200,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
  });
  return NextResponse.json({data:{success:true},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(_e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){
   try{
    await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});
   }catch(_e){
    // Preserve the original request failure; the processing lease remains the recovery boundary.
   }
  }
  return internalApiErrorResponse(requestId);
 }
}
