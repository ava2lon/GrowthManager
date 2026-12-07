import Link from "next/link";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";
import {DashboardIcon} from "lucide-react";

export default async function N8nPage(){
 const {membership,workspace,workspaceRole} = await requireWorkspaceContext();
 const integrations = await db.integration.findMany({
  where:{workspaceId:workspace.id,provider:"n8n"},
  select:{id:true,name:true,status:true,lastValidatedAt:true,lastExecutionSyncAt:true,lastErrorAt:true,lastErrorCode:true,updatedAt:true},
  orderBy:{updatedAt:"desc"},
 });
 const n8n = integrations[0];
 const workflows = n8n ? await db.n8nWorkflow.findMany({where:{integrationId:n8n.id},select:{id:true,name:true,active:true,lastSyncedAt:true},orderBy:{lastSyncedAt:"desc"},take:5}) : [];
 const executions = n8n ? await db.n8nExecutionSnapshot.findMany({where:{integrationId:n8n.id},select:{id:true,executionId:true,workflowId:true,status:true,startedAt:true},orderBy:{startedAt:"desc"},take:5}) : [];
 return (
  <div className="space-y-6">
   <div>
    <h1 className="text-2xl font-bold text-slate-900">n8n Workflow Management</h1>
    <p className="text-slate-600">Connect, sync, and monitor your n8n automation workflows.</p>
   </div>
   <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
    <div className="rounded-xl border border-slate-200 bg-white p-6">
     <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Connection</p>
     <p className="mt-1 text-lg font-semibold text-slate-900">{n8n ? n8n.status : "Disconnected"}</p>
     {n8n && n8n.lastErrorCode && <p className="mt-1 text-xs text-rose-600">{n8n.lastErrorCode.replaceAll("_"," ").toLowerCase()}</p>}
     <p className="mt-4 text-xs text-slate-500">{n8n?.lastValidatedAt ? "Last validated "+n8n.lastValidatedAt.toLocaleString() : "Not yet connected"}</p>
     <div className="mt-6 flex gap-3">
      {n8n ? (
       <Link href={`/dashboard/integrations/n8n/connections/${n8n.id}`} className="flex-1 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-indigo-500">Manage</Link>
      ) : (
       <Link href="/dashboard/integrations" className="flex-1 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-indigo-500">Connect n8n</Link>
      )}
      <Link href="/dashboard/integrations/n8n/connections" className="inline-block rounded-lg border border-slate-300 px-4 py-2 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50">Connections</Link>
     </div>
    </div>
    <div className="rounded-xl border border-slate-200 bg-white p-6">
     <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Workflows</p>
     <p className="mt-1 text-lg font-semibold text-slate-900">{workflows.length}</p>
     <p className="mt-1 text-xs text-slate-500">{workflows.filter(w=>w.active).length} active</p>
     <Link href="/dashboard/integrations/n8n/workflows" className="mt-4 inline-block text-sm font-semibold text-indigo-600 hover:text-indigo-500">View all workflows →</Link>
    </div>
    <div className="rounded-xl border border-slate-200 bg-white p-6">
     <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Executions</p>
     <p className="mt-1 text-lg font-semibold text-slate-900">{executions.length}</p>
     <p className="mt-1 text-xs text-slate-500">{executions.filter(e=>e.status==="error").length} failed</p>
     <Link href="/dashboard/integrations/n8n/executions" className="mt-4 inline-block text-sm font-semibold text-indigo-600 hover:text-indigo-500">View all executions →</Link>
    </div>
   </div>
   {workflows.length && (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
     <h2 className="text-sm font-semibold text-slate-900 mb-4">Recent Workflows</h2>
     <div className="overflow-x-auto">
      <table className="w-full text-sm">
       <thead>
        <tr className="border-b border-slate-200">
         <th className="text-left pb-2 text-xs font-semibold text-slate-500">Name</th>
         <th className="text-left pb-2 text-xs font-semibold text-slate-500">Status</th>
         <th className="text-right pb-2 text-xs font-semibold text-slate-500">Last Synced</th>
        </tr>
       </thead>
       <tbody>
        {workflows.map((w)=>(<tr key={w.id} className="border-b border-slate-100">
         <td className="pb-3">{w.name}</td>
         <td className="pb-3"><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${w.active?"bg-emerald-100 text-emerald-700":"bg-slate-100 text-slate-600"}`}>{w.active?"Active":"Inactive"}</span></td>
         <td className="pb-3 text-right text-slate-500">{w.lastSyncedAt?w.lastSyncedAt.toLocaleString():"-"}</td>
        </tr>))}
       </tbody>
      </table>
     </div>
    </section>
   )}
  </div>
 );
}
