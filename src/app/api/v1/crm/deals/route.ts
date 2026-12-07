import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency,releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {dealCreateSchema,querySchema} from "@/lib/crm/validation";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {DealStatus} from "@prisma/client";
import {Prisma} from "@prisma/client";
export const runtime="nodejs";
export const dynamic="force-dynamic";

const MAX_CREATE_BODY_BYTES=16*1024;
const IDEMPOTENCY_KEY_PATTERN=/^[A-Za-z0-9._:-]{8,128}$/;

async function readBoundedBody(request:Request,maxBytes:number){
 const declaredLength=request.headers.get("content-length");
 if(declaredLength!==null){
  const parsedLength=Number(declaredLength);
  if(Number.isFinite(parsedLength)&&parsedLength>maxBytes){
   await request.body?.cancel().catch(()=>undefined);
   return {kind:"TOO_LARGE" as const};
  }
 }
 if(!request.body)return {kind:"OK" as const,text:""};
 const reader=request.body.getReader();
 const chunks:Uint8Array[]=[];
 let totalBytes=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   totalBytes+=value.byteLength;
   if(totalBytes>maxBytes){
    await reader.cancel().catch(()=>undefined);
    return {kind:"TOO_LARGE" as const};
   }
   chunks.push(value);
  }
 }finally{
  reader.releaseLock();
 }
 const body=new Uint8Array(totalBytes);
 let offset=0;
 for(const chunk of chunks){
  body.set(chunk,offset);
  offset+=chunk.byteLength;
 }
 return {kind:"OK" as const,text:new TextDecoder("utf-8").decode(body)};
}

async function getCrmWorkspaceContext(){
 const context=await getWebsiteWorkspaceContext();
 if(!context)return null;
 if(!hasMinimumWorkspaceRole(context.membership.role,"MEMBER"))return null;
 return context;
}

export async function GET(request:Request){
 const requestId=createRequestId();
 try{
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
  const url=new URL(request.url);
  const query=querySchema.safeParse(Object.fromEntries(url.searchParams));
  if(!query.success)return apiErrorResponse("VALIDATION_ERROR","Invalid query parameters.",400,requestId);
  const {page,limit,search,status,assignedToId,pipelineId,stageId,sortBy,sortOrder}=query.data;
  const where:{workspaceId:string;isDeleted:boolean;OR?:Array<Record<string,unknown>>;status?:DealStatus;ownerId?:string;pipelineId?:string;stageId?:string}={workspaceId,isDeleted:false};
  if(search){
   where.OR=[
    {name:{contains:search,mode:"insensitive"}},
    {description:{contains:search,mode:"insensitive"}},
   ];
  }
  if(status)where.status=status as DealStatus;
  if(assignedToId)where.ownerId=assignedToId;
  if(pipelineId)where.pipelineId=pipelineId;
  if(stageId)where.stageId=stageId;
  const orderBy=sortBy?{[sortBy]:sortOrder}:{createdAt:"desc" as const};
  const [deals,total]=await Promise.all([
   db.deal.findMany({where,orderBy,skip:(page-1)*limit,take:limit,include:{
    pipeline:{select:{id:true,name:true}},
    stage:{select:{id:true,name:true,type:true,color:true}},
    contact:{select:{id:true,firstName:true,lastName:true,email:true,companyName:true}},
    owner:{select:{id:true,name:true,email:true}},
   }}),
   db.deal.count({where}),
  ]);
  return NextResponse.json({data:deals,meta:{page,limit,total,totalPages:Math.ceil(total/limit)},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch{return internalApiErrorResponse(requestId);}
}

export async function POST(request:Request){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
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
  const body=await readBoundedBody(request,MAX_CREATE_BODY_BYTES);
  if(body.kind==="TOO_LARGE")return apiErrorResponse("VALIDATION_ERROR","Request body exceeds the 16 KiB limit.",413,requestId);
  let parsedBody:unknown;
  try{parsedBody=JSON.parse(body.text);}catch{return apiErrorResponse("VALIDATION_ERROR","A valid JSON request body is required.",400,requestId);}
  const parsed=dealCreateSchema.safeParse(parsedBody);
  if(!parsed.success)return apiErrorResponse("VALIDATION_ERROR","Invalid deal details.",400,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"POST",route:"/api/v1/crm/deals",requestBody:body.text});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  const dealData = {...parsed.data, value: parsed.data.value ?? 0, metadata: parsed.data.metadata as Prisma.InputJsonValue | undefined};
  const deal=await db.$transaction(async tx=>{
   const created=await tx.deal.create({data:{workspaceId,...dealData,createdById:userId,updatedById:userId}});
   await tx.activityLog.create({data:{workspaceId,userId,action:"deal.created",entityType:"Deal",entityId:created.id,metadata:{source:bearer?"api_key":"session"}}});
   await tx.cRMActivity.create({data:{dealId:created.id,workspaceId,userId,type:"NOTE",title:"Deal created",description:"Deal was created",occurredAt:new Date()}});
   await tx.dealStageHistory.create({data:{dealId:created.id,workspaceId,toStageId:created.stageId,changedById:userId,changedAt:new Date()}});
   if(idempotencyRecordId){
    const responseBody={data:{...created,createdAt:created.createdAt.toISOString()},request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:201,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
   return created;
  });
  return NextResponse.json({data:deal,request_id:requestId},{status:201,headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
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
