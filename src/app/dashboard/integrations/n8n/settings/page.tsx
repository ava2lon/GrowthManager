import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";

export default async function N8nSettingsPage(){
 const {workspace,userId} = await requireWorkspaceContext();
 const n8n = await db.integration.findFirst({where:{workspaceId:workspace.id,provider:"n8n"},select:{id:true,syncEnabled:true,syncIntervalMinutes:true,retentionDays:true,status:true}});
 return (
  <div className="space-y-6">
   <div>
    <h1 className="text-2xl font-bold text-slate-900">n8n Settings</h1>
    <p className="text-slate-600">Configure workspace n8n synchronization behavior.</p>
   </div>
   <form action={async (fd:FormData)=>{}} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
    <h2 className="text-sm font-semibold text-slate-900">Synchronization</h2>
    <label className="flex items-center gap-3">
     <input type="checkbox" name="syncEnabled" defaultChecked={n8n?.syncEnabled} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"/>
     <span className="text-sm text-slate-700">Enable automatic workflow sync</span>
    </label>
    <label className="flex flex-col gap-2">
     <span className="text-xs font-semibold text-slate-500">Sync interval (minutes)</span>
     <input name="syncIntervalMinutes" type="number" defaultValue={n8n?.syncIntervalMinutes??60} min="5" max="10080" className="rounded border border-slate-300 px-3 py-2 text-sm"/>
    </label>
    <label className="flex flex-col gap-2">
     <span className="text-xs font-semibold text-slate-500">Execution retention (days)</span>
     <input name="retentionDays" type="number" defaultValue={n8n?.retentionDays??30} min="1" max="365" className="rounded border border-slate-300 px-3 py-2 text-sm"/>
    </label>
    <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500">Save Settings</button>
   </form>
  </div>
 );
}
