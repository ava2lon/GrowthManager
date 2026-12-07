import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";

export default async function N8nExecutionsPage(){
 const {workspace} = await requireWorkspaceContext();
 const n8n = await db.integration.findFirst({where:{workspaceId:workspace.id,provider:"n8n"},select:{id:true,status:true}});
 const executions = n8n ? await db.n8nExecutionSnapshot.findMany({where:{integrationId:n8n.id},select:{id:true,executionId:true,workflowId:true,status:true,mode:true,startedAt:true,stoppedAt:true},orderBy:{startedAt:"desc"}}) : [];
 return (
  <div className="space-y-6">
   <div>
    <h1 className="text-2xl font-bold text-slate-900">Executions</h1>
    <p className="text-slate-600">n8n workflow execution history.</p>
   </div>
   {!n8n || n8n.status!=="CONNECTED" ? (
    <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
     <p className="text-slate-500">No connected n8n instance. Connect one to view executions.</p>
    </div>
   ) : (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
     <h2 className="text-sm font-semibold text-slate-900 mb-4">Execution History</h2>
     {executions.length===0 ? (
      <p className="text-slate-500">No executions recorded yet.</p>
     ) : (
      <table className="w-full text-sm">
       <thead>
        <tr className="border-b border-slate-200 text-left">
         <th className="pb-3 text-xs font-semibold text-slate-500">Execution</th>
         <th className="pb-3 text-xs font-semibold text-slate-500">Workflow</th>
         <th className="pb-3 text-xs font-semibold text-slate-500">Status</th>
         <th className="pb-3 text-xs font-semibold text-slate-500">Started</th>
        </tr>
       </thead>
       <tbody>
        {executions.map((e)=>(<tr key={e.id} className="border-b border-slate-100">
         <td className="pb-3">{e.executionId}</td>
         <td className="pb-3">{e.workflowId}</td>
         <td className="pb-3"><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${e.status==="success"?"bg-emerald-100 text-emerald-700":e.status==="error"?"bg-rose-100 text-rose-700":"bg-slate-100 text-slate-600"}`}>{e.status}</span></td>
         <td className="pb-3 text-slate-500">{e.startedAt?e.startedAt.toLocaleString():"-"}</td>
        </tr>))}
       </tbody>
      </table>
     )}
    </div>
   )}
  </div>
 );
}
