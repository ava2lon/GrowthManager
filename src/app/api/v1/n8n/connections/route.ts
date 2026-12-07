import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency,releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {n8nConnectionCreateSchema,n8nConnectionPatchSchema,n8nQuerySchema} from "@/lib/n8n/validation";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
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

async function getN8nWorkspaceContext(){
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
   const auth=await authenticateApiKey(request,"n8n:read");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getN8nWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   workspaceId=context.workspace.id;
  }
  const url=new URL(request.url);
  const query=n8nQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if(!query.success)return apiErrorResponse("VALIDATION_ERROR","Invalid query parameters.",400,requestId);
  const {page,limit,search,status,active,integrationId,sortBy,sortOrder}=query.data;
  const where:{workspaceId:string;provider:string;status?:string;name?:{contains:string;mode:"insensitive"};}={workspaceId,provider:"n8n"};
  if(status)where.status=status;
  if(active!==undefined)where.status=active?"CONNECTED":"DISCONNECTED";
  if(search)where.name={contains:search,mode:"insensitive"};
  const orderBy=sortBy?{[sortBy]:sortOrder}:{updatedAt:"desc" as const};
  const [connections,total]=await Promise.all([
   db.integration.findMany({where,orderBy,skip:(page-1)*limit,take:limit,select:{
    id:true,name:true,status:true,lastValidatedAt:true,lastExecutionSyncAt:true,lastErrorAt:true,lastErrorCode:true,createdAt:true,updatedAt:true,
   }}),
   db.integration.count({where}),
  ]);
  return NextResponse.json({data:connections,meta:{page,limit,total,totalPages:Math.ceil(total/limit)},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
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
   const auth=await authenticateApiKey(request,"n8n:write");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getN8nWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   if(!hasMinimumWorkspaceRole(context.membership.role,"ADMIN"))return apiErrorResponse("FORBIDDEN","Workspace administrator access is required.",403,requestId);
   workspaceId=context.workspace.id;userId=context.userId;
  }
  const body=await readBoundedBody(request,MAX_CREATE_BODY_BYTES);
  if(body.kind==="TOO_LARGE")return apiErrorResponse("VALIDATION_ERROR","Request body exceeds the 16 KiB limit.",413,requestId);
  let parsedBody:unknown;
  try{parsedBody=JSON.parse(body.text);}catch{return apiErrorResponse("VALIDATION_ERROR","A valid JSON request body is required.",400,requestId);}
  const parsed=n8nConnectionCreateSchema.safeParse(parsedBody);
  if(!parsed.success)return apiErrorResponse("VALIDATION_ERROR","Invalid connection details.",400,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"POST",route:"/api/v1/n8n/connections",requestBody:body.text});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  const {validateN8nConnection,normalizeN8nBaseUrl} = await import("@/lib/n8n-client");
  let baseUrl:string;
  try{
   baseUrl=normalizeN8nBaseUrl(parsed.data.baseUrl);
   await validateN8nConnection(baseUrl,parsed.data.apiKey);
  }catch(error){
   const message=error instanceof Error?error.message:"";
   if(message==="N8N_AUTH_FAILED")return apiErrorResponse("VALIDATION_ERROR","n8n rejected this API key. Check the key and its workflow:list permission.",400,requestId);
   if(message==="N8N_PROVIDER_RATE_LIMITED")return apiErrorResponse("VALIDATION_ERROR","n8n rate-limited the validation request. Wait before retrying.",400,requestId);
   if(message==="N8N_HOST_NOT_ALLOWED")return apiErrorResponse("VALIDATION_ERROR","This n8n host is not approved. Use an n8n Cloud host or ask the platform administrator to allowlist your self-hosted hostname.",400,requestId);
   return apiErrorResponse("VALIDATION_ERROR","Could not validate the n8n connection. Check the URL, API availability, and TLS configuration.",400,requestId);
  }
  const {encryptIntegrationCredentials} = await import("@/lib/integration-crypto");
  const encrypted=encryptIntegrationCredentials({baseUrl,apiKey:parsed.data.apiKey},workspaceId,"n8n-"+workspaceId);
  const existing=await db.integration.findUnique({where:{workspaceId_provider:{workspaceId,provider:"n8n"}},select:{id:true,status:true}});
  let connection;
  if(existing&&existing.status!=="DISCONNECTED"){
   return apiErrorResponse("CONFLICT","An n8n integration is already configured in this workspace.",409,requestId);
  }
  connection=await db.$transaction(async tx=>{
   const created=existing?await tx.integration.update({where:{id:existing.id},data:{name:"n8n",status:"CONNECTED",credentialsEncrypted:encrypted,lastValidatedAt:new Date(),lastErrorAt:null,lastErrorCode:null},select:{id:true,name:true,status:true,lastValidatedAt:true,createdAt:true,updatedAt:true}}):await tx.integration.create({data:{workspaceId,provider:"n8n",name:"n8n",status:"CONNECTED",credentialsEncrypted:encrypted,lastValidatedAt:new Date()},select:{id:true,name:true,status:true,lastValidatedAt:true,createdAt:true,updatedAt:true}});
   await tx.activityLog.create({data:{workspaceId,userId,action:"integration.n8n_connected",entityType:"integration",entityId:created.id,metadata:{provider:"n8n",validation:"success"}}});
   if(idempotencyRecordId){
    const responseBody={data:{...created,createdAt:created.createdAt?.toISOString()??null,updatedAt:created.updatedAt?.toISOString()??null},request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:201,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
   return created;
  });
  return NextResponse.json({data:connection,request_id:requestId},{status:201,headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){
   try{await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});}catch{}
  }
  return internalApiErrorResponse(requestId);
 }
}
