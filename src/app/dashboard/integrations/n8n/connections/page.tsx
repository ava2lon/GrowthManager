import Link from "next/link";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";

export default async function N8nConnectionsPage(){
 const {workspace} = await requireWorkspaceContext();
 const connections = await db.integration.findMany({
  where:{workspaceId:workspace.id,provider:"n8n"},
  select:{id:true,name:true,status:true,lastValidatedAt:true,lastExecutionSyncAt:true,lastErrorAt:true,lastErrorCode:true,createdAt:true,updatedAt:true},
  orderBy:{updatedAt:"desc"},
 });
 return (
  <div className="space-y-6">
   <div>
    <h1 className="text-2xl font-bold text-slate-900">n8n Connections</h1>
    <p className="text-slate-600">Manage your connected n8n instances.</p>
   </div>
   <div className="rounded-xl border border-slate-200 bg-white p-6">
    <div className="flex items-center justify-between mb-6">
     <h2 className="text-sm font-semibold text-slate-900">Connections</h2>
     <Link href="/dashboard/integrations" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Back</Link>
    </div>
    {connections.length===0 ? (
     <div className="text-center py-12">
      <p className="text-slate-500">No n8n connections yet. Connect an instance from the Integrations page.</p>
     </div>
    ) : (
     <table className="w-full text-sm">
      <thead>
       <tr className="border-b border-slate-200 text-left">
        <th className="pb-3 text-xs font-semibold text-slate-500">Name</th>
        <th className="pb-3 text-xs font-semibold text-slate-500">Status</th>
        <th className="pb-3 text-xs font-semibold text-slate-500">Last Validated</th>
        <th className="pb-3 text-xs font-semibold text-slate-500">Last Sync</th>
        <th className="pb-3 text-xs font-semibold text-slate-500">Actions</th>
       </tr>
      </thead>
      <tbody>
       {connections.map((c)=>(<tr key={c.id} className="border-b border-slate-100">
        <td className="pb-3">{c.name}</td>
        <td className="pb-3"><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${c.status==="CONNECTED"?"bg-emerald-100 text-emerald-700":c.status==="ERROR"?"bg-rose-100 text-rose-700":"bg-slate-100 text-slate-600"}`}>{c.status}</span></td>
        <td className="pb-3 text-slate-500">{c.lastValidatedAt?c.lastValidatedAt.toLocaleString():"-"}</td>
        <td className="pb-3 text-slate-500">{c.lastExecutionSyncAt?c.lastExecutionSyncAt.toLocaleString():"-"}</td>
        <td className="pb-3">
         <Link href={`/dashboard/integrations/n8n/connections/${c.id}`} className="text-xs font-semibold text-indigo-600 hover:text-indigo-500">Manage</Link>
        </td>
       </tr>))}
      </tbody>
     </table>
    )}
   </div>
  </div>
 );
}
