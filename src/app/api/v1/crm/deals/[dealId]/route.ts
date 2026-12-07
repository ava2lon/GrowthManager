import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency,releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {dealPatchSchema} from "@/lib/crm/validation";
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

function cleanUpdateData(data:Record<string,unknown>):Record<string,unknown>{
 const cleaned:Record<string,unknown>={};
 for(const [key,value] of Object.entries(data)){
  if(value!==undefined){
   cleaned[key]=value;
  }
 }
 return cleaned;
}

export async function GET(request:Request,{params}:{params:Promise<{dealId:string}>}){
 const requestId=createRequestId();
 try{
  const {dealId}=await params;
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
  const deal=await db.deal.findFirst({where:{id:dealId,workspaceId,isDeleted:false},include:{
   pipeline:{select:{id:true,name:true}},
   stage:{select:{id:true,name:true,type:true,color:true,order:true}},
   contact:{select:{id:true,firstName:true,lastName:true,email:true,companyName:true}},
   owner:{select:{id:true,name:true,email:true}},
   contacts:{include:{contact:{select:{id:true,firstName:true,lastName:true,email:true,companyName:true,jobTitle:true}}}},
   activities:{orderBy:{occurredAt:"desc"},take:50,include:{user:{select:{id:true,name:true,email:true}}}},
   crmTasks:{where:{status:{in:["PENDING","IN_PROGRESS"]}},orderBy:{dueAt:"asc"},take:20,include:{assignedTo:{select:{id:true,name:true,email:true}}}},
   stageHistory:{orderBy:{changedAt:"desc"},include:{fromStage:{select:{id:true,name:true}},toStage:{select:{id:true,name:true}},changedBy:{select:{id:true,name:true}}}}}});
  if(!deal)return apiErrorResponse("NOT_FOUND","Deal not found.",404,requestId);
  return NextResponse.json({data:deal,request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch{return internalApiErrorResponse(requestId);}
}

export async function PATCH(request:Request,{params}:{params:Promise<{dealId:string}>}){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
  const {dealId}=await params;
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
  const existing=await db.deal.findFirst({where:{id:dealId,workspaceId,isDeleted:false}});
  if(!existing)return apiErrorResponse("NOT_FOUND","Deal not found.",404,requestId);
  let parsedBody:unknown;
  try{parsedBody=await request.json();}catch{return apiErrorResponse("VALIDATION_ERROR","A valid JSON request body is required.",400,requestId);}
  const parsed=dealPatchSchema.safeParse(parsedBody);
  if(!parsed.success)return apiErrorResponse("VALIDATION_ERROR","Invalid deal details.",400,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"PATCH",route:`/api/v1/crm/deals/${dealId}`,requestBody:JSON.stringify(parsedBody)});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  const dealData = cleanUpdateData({...parsed.data, metadata: parsed.data.metadata as Prisma.InputJsonValue | undefined, updatedById: userId});
  const deal=await db.$transaction(async tx=>{
   const updated=await tx.deal.update({where:{id:dealId},data:dealData});
   await tx.activityLog.create({data:{workspaceId,userId,action:"deal.updated",entityType:"Deal",entityId:dealId,metadata:{source:bearer?"api_key":"session"}}});
   if(parsed.data.stageId && parsed.data.stageId !== existing.stageId){
    await tx.dealStageHistory.create({data:{dealId,workspaceId,fromStageId:existing.stageId,toStageId:parsed.data.stageId,changedById:userId,changedAt:new Date()}});
    await tx.cRMActivity.create({data:{dealId,workspaceId,userId,type:"NOTE",title:"Deal stage changed",description:"Deal moved from one stage to another",occurredAt:new Date()}});
   }
   if(parsed.data.status && parsed.data.status !== existing.status && (parsed.data.status==="WON" || parsed.data.status==="LOST")){
    await tx.cRMActivity.create({data:{dealId,workspaceId,userId,type:"NOTE",title:`Deal ${parsed.data.status.toLowerCase()}`,description:`Deal was marked as ${parsed.data.status}`,occurredAt:new Date()}});
   }
   if(idempotencyRecordId){
    const responseBody={data:{...updated,updatedAt:updated.updatedAt.toISOString()},request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:200,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
   return updated;
  });
  return NextResponse.json({data:deal,request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){
   try{
    await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});
   }catch{
    // Preserve the original request failure; the processing lease remains the recovery boundary.
   }
  }
  if(typeof e==="object"&&e!==null&&"code" in e&&e.code==="P2002")return apiErrorResponse("CONFLICT","A deal with this name already exists.",409,requestId);
  return internalApiErrorResponse(requestId);
 }
}

export async function DELETE(request:Request,{params}:{params:Promise<{dealId:string}>}){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
  const {dealId}=await params;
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
  const existing=await db.deal.findFirst({where:{id:dealId,workspaceId,isDeleted:false}});
  if(!existing)return apiErrorResponse("NOT_FOUND","Deal not found.",404,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"DELETE",route:`/api/v1/crm/deals/${dealId}`,requestBody:""});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  await db.$transaction(async tx=>{
   await tx.deal.update({where:{id:dealId},data:{isDeleted:true,deletedAt:new Date()}});
   await tx.activityLog.create({data:{workspaceId,userId,action:"deal.deleted",entityType:"Deal",entityId:dealId,metadata:{source:bearer?"api_key":"session"}}});
   if(idempotencyRecordId){
    const responseBody={data:{success:true},request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:200,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
  });
  return NextResponse.json({data:{success:true},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch{
  if(idempotencyRecordId&&idempotencyWorkspaceId){
   try{
    await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});
   }catch{
    // Preserve the original request failure; the processing lease remains the recovery boundary.
   }
  }
  return internalApiErrorResponse(requestId);
 }
}
