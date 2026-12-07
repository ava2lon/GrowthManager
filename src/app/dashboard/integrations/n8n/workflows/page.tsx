import Link from "next/link";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";

export default async function N8nWorkflowsPage(){
 const {workspace} = await requireWorkspaceContext();
 const n8n = await db.integration.findFirst({where:{workspaceId:workspace.id,provider:"n8n"},select:{id:true,status:true}});
 const workflows = n8n ? await db.n8nWorkflow.findMany({where:{integrationId:n8n.id},select:{id:true,externalId:true,name:true,active:true,tags:true,nodeCount:true,lastSyncedAt:true},orderBy:{lastSyncedAt:"desc"}}) : [];
 return (
  <div className="space-y-6">
   <div>
    <h1 className="text-2xl font-bold text-slate-900">Workflows</h1>
    <p className="text-slate-600">Discovered n8n workflows from your connected instance.</p>
   </div>
   {!n8n || n8n.status!=="CONNECTED" ? (
    <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
     <p className="text-slate-500">No connected n8n instance. Connect one to discover workflows.</p>
    </div>
   ) : (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
     <div className="flex items-center justify-between mb-4">
      <h2 className="text-sm font-semibold text-slate-900">Workflows</h2>
      <button className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500">Sync</button>
     </div>
     {workflows.length===0 ? (
      <p className="text-slate-500">No workflows discovered yet.</p>
     ) : (
      <table className="w-full text-sm">
       <thead>
        <tr className="border-b border-slate-200 text-left">
         <th className="pb-3 text-xs font-semibold text-slate-500">Name</th>
         <th className="pb-3 text-xs font-semibold text-slate-500">Active</th>
         <th className="pb-3 text-xs font-semibold text-slate-500">Nodes</th>
         <th className="pb-3 text-xs font-semibold text-slate-500">Last Synced</th>
        </tr>
       </thead>
       <tbody>
        {workflows.map((w)=>(<tr key={w.id} className="border-b border-slate-100">
         <td className="pb-3">{w.name}</td>
         <td className="pb-3"><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${w.active?"bg-emerald-100 text-emerald-700":"bg-slate-100 text-slate-600"}`}>{w.active?"Yes":"No"}</span></td>
         <td className="pb-3">{w.nodeCount}</td>
         <td className="pb-3 text-slate-500">{w.lastSyncedAt?w.lastSyncedAt.toLocaleString():"-"}</td>
        </tr>))}
       </tbody>
      </table>
     )}
    </div>
   )}
  </div>
 );
}
