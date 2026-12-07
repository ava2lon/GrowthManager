// n8n connections detail route - Phase 6
import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency,releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {n8nConnectionPatchSchema,n8nQuerySchema} from "@/lib/n8n/validation";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
export const runtime="nodejs";
export const dynamic="force-dynamic";

const MAX_PATCH_BODY_BYTES=16*1024;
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

async function getN8nWorkspaceContext(){
 const context=await getWebsiteWorkspaceContext();
 if(!context)return null;
 if(!hasMinimumWorkspaceRole(context.membership.role,"MEMBER"))return null;
 return context;
}

function redactConnection(integration:{id:string;name:string;status:string;lastValidatedAt:Date|null;lastErrorAt:Date|null;lastErrorCode:string|null;createdAt:Date;updatedAt:Date;}){
 return {id:integration.id,name:integration.name,status:integration.status,lastValidatedAt:integration.lastValidatedAt?.toISOString()??null,lastErrorAt:integration.lastErrorAt?.toISOString()??null,lastErrorCode:integration.lastErrorCode,createdAt:integration.createdAt.toISOString(),updatedAt:integration.updatedAt.toISOString()};
}

export async function GET(request:Request,{params}:{params:Promise<{integrationId:string}>}){
 const requestId=createRequestId();
 try{
  const {integrationId}=await params;
  const bearer=request.headers.get("authorization")?.startsWith("Bearer ")??false;
  let workspaceId:string;
  if(bearer){
   const auth=await authenticateApiKey(request,"n8n:read");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getN8nWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   workspaceId=context.workspace.id;
  }
  const integration=await db.integration.findFirst({where:{id:integrationId,workspaceId,provider:"n8n"},select:{id:true,name:true,status:true,lastValidatedAt:true,lastExecutionSyncAt:true,lastErrorAt:true,lastErrorCode:true,createdAt:true,updatedAt:true}});
  if(!integration)return apiErrorResponse("NOT_FOUND","n8n connection not found in this workspace.",404,requestId);
  return NextResponse.json({data:redactConnection(integration),request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch{return internalApiErrorResponse(requestId);}
}

export async function PATCH(request:Request,{params}:{params:Promise<{integrationId:string}>}){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
  const {integrationId}=await params;
  const bearer=request.headers.get("authorization")?.startsWith("Bearer ")??false;
  let workspaceId:string;
  let userId:string|null=null;
  if(bearer){
   const auth=await authenticateApiKey(request,"n8n:write");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getN8nWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   if(!hasMinimumWorkspaceRole(context.membership.role,"ADMIN"))return apiErrorResponse("FORBIDDEN","Workspace administrator access is required.",403,requestId);
   workspaceId=context.workspace.id;userId=context.userId;
  }
  const body=await readBoundedBody(request,MAX_PATCH_BODY_BYTES);
  if(body.kind==="TOO_LARGE")return apiErrorResponse("VALIDATION_ERROR","Request body exceeds the 16 KiB limit.",413,requestId);
  let parsedBody:unknown;
  try{parsedBody=JSON.parse(body.text);}catch{return apiErrorResponse("VALIDATION_ERROR","A valid JSON request body is required.",400,requestId);}
  const parsed=n8nConnectionPatchSchema.safeParse(parsedBody);
  if(!parsed.success)return apiErrorResponse("VALIDATION_ERROR","Invalid connection details.",400,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"PATCH",route:`/api/v1/n8n/connections/${integrationId}`,requestBody:body.text});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  const integration=await db.integration.findFirst({where:{id:integrationId,workspaceId,provider:"n8n"},select:{id:true,status:true,credentialsEncrypted:true}});
  if(!integration)return apiErrorResponse("NOT_FOUND","n8n connection not found in this workspace.",404,requestId);
  const updateData:{name?:string;status?:string;credentialsEncrypted?:string;lastValidatedAt?:Date;lastErrorAt?:Date|null;lastErrorCode?:string|null}={};
  if(parsed.data.baseUrl||parsed.data.apiKey){
   const {validateN8nConnection,normalizeN8nBaseUrl}=await import("@/lib/n8n-client");
   const {decryptIntegrationCredentials}=await import("@/lib/integration-crypto");
   const {encryptIntegrationCredentials}=await import("@/lib/integration-crypto");
   let credentials:{baseUrl:string;apiKey:string};
   if(integration.credentialsEncrypted){
    try{credentials=decryptIntegrationCredentials(integration.credentialsEncrypted,workspaceId,integrationId) as {baseUrl:string;apiKey:string};}catch{return apiErrorResponse("VALIDATION_ERROR","Could not decrypt saved n8n credentials. Reconnect the integration.",400,requestId);}
   }else{credentials={baseUrl:"",apiKey:"";}
   const baseUrl=parsed.data.baseUrl??credentials.baseUrl;
   const apiKey=parsed.data.apiKey??credentials.apiKey;
   try{
    const normalized=normalizeN8nBaseUrl(baseUrl);
    await validateN8nConnection(normalized,apiKey);
    const encrypted=encryptIntegrationCredentials({baseUrl:normalized,apiKey},workspaceId,integrationId);
    updateData.credentialsEncrypted=encrypted;
    updateData.lastValidatedAt=new Date();
    updateData.lastErrorAt=null;
    updateData.lastErrorCode=null;
   }catch(error){
    const message=error instanceof Error?error.message:"";
    if(message==="N8N_AUTH_FAILED")return apiErrorResponse("VALIDATION_ERROR","n8n rejected this API key. Check the key and its workflow:list permission.",400,requestId);
    if(message==="N8N_PROVIDER_RATE_LIMITED")return apiErrorResponse("VALIDATION_ERROR","n8n rate-limited the validation request. Wait before retrying.",400,requestId);
    if(message==="N8N_HOST_NOT_ALLOWED")return apiErrorResponse("VALIDATION_ERROR","This n8n host is not approved.",400,requestId);
    return apiErrorResponse("VALIDATION_ERROR","Could not validate the n8n connection.",400,requestId);
   }
  }
  const updated=await db.$transaction(async tx=>{
   const changed=await tx.integration.updateMany({where:{id:integration.id,workspaceId,provider:"n8n",status:integration.status},data:updateData});
   if(changed.count!==1)throw new Error("Integration changed concurrently. Refresh and retry.");
   const record=await tx.integration.findUnique({where:{id:integration.id},select:{id:true,name:true,status:true,lastValidatedAt:true,lastErrorAt:true,lastErrorCode:true,createdAt:true,updatedAt:true}});
   await tx.activityLog.create({data:{workspaceId,userId,action:"integration.n8n_updated",entityType:"integration",entityId:integration.id,metadata:{provider:"n8n",fields:Object.keys(updateData)}}});
   if(idempotencyRecordId){
    const responseBody={data:redactConnection(record as never),request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:200,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
   return record;
  });
  if(!updated)return internalApiErrorResponse(requestId);
  return NextResponse.json({data:redactConnection(updated as never),request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){
   try{await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});}catch{}
  }
  return internalApiErrorResponse(requestId);
 }
}

export async function DELETE(request:Request,{params}:{params:Promise<{integrationId:string}>}){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
  const {integrationId}=await params;
  const bearer=request.headers.get("authorization")?.startsWith("Bearer ")??false;
  let workspaceId:string;
  let userId:string|null=null;
  if(bearer){
   const auth=await authenticateApiKey(request,"n8n:write");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getN8nWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   if(!hasMinimumWorkspaceRole(context.membership.role,"ADMIN"))return apiErrorResponse("FORBIDDEN","Workspace administrator access is required.",403,requestId);
   workspaceId=context.workspace.id;userId=context.userId;
  }
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"DELETE",route:`/api/v1/n8n/connections/${integrationId}`,requestBody:""});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  const integration=await db.integration.findFirst({where:{id:integrationId,workspaceId,provider:"n8n"},select:{id:true,status:true}});
  if(!integration)return apiErrorResponse("NOT_FOUND","n8n connection not found in this workspace.",404,requestId);
  const changed=await db.$transaction(async tx=>{
   const updated=await tx.integration.updateMany({where:{id:integration.id,workspaceId,provider:"n8n",status:{not:"DISCONNECTED"}},data:{status:"DISCONNECTED",credentialsEncrypted:null,lastExecutionSyncAt:null,lastExecutionSyncCursor:null,lastErrorAt:null,lastErrorCode:null}});
   if(updated.count!==1)throw new Error("Integration changed concurrently. Refresh and retry.");
   await tx.activityLog.create({data:{workspaceId,userId,action:"integration.n8n_disconnected",entityType:"integration",entityId:integration.id,metadata:{provider:"n8n",previousStatus:integration.status}}});
   if(idempotencyRecordId){
    const responseBody={data:{id:integration.id,status:"DISCONNECTED"},request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:200,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
   return true;
  });
  if(!changed)return internalApiErrorResponse(requestId);
  return NextResponse.json({data:{id:integrationId,status:"DISCONNECTED"},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){
   try{await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});}catch{}
  }
  return internalApiErrorResponse(requestId);
 }
}
