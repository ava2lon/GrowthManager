import Link from "next/link";
import { ArrowLeft, AlertCircle } from "lucide-react";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";
import { AutomationCreateForm } from "../automation-create-form";

export default async function NewAutomationPage() {
  const { workspace, membership } = await requireWorkspaceContext();
  if (!hasMinimumWorkspaceRole(membership.role, "ADMIN")) {
    return <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center"><AlertCircle className="mx-auto text-amber-600" size={36} /><h1 className="mt-3 text-xl font-semibold text-amber-950">Administrator access required</h1><p className="mt-2 text-sm text-amber-800">Only workspace administrators can create automations.</p></div>;
  }
  const [integration, templates] = await Promise.all([
    db.integration.findFirst({ where: { workspaceId: workspace.id, provider: "resend", status: "CONNECTED", credentialsEncrypted: { not: null } }, select: { id: true } }),
    db.emailTemplate.findMany({ where: { workspaceId: workspace.id }, select: { id: true, name: true, subject: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/dashboard/email/automations" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft size={16} /> Back to automations</Link>
      <div><p className="text-xs font-bold tracking-widest text-pink-600">EMAIL MARKETING</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Create Automation</h1><p className="mt-2 text-sm text-slate-500">Configure a trigger and a real execution action. New automations are saved as drafts.</p></div>
      {!integration ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6"><h2 className="font-semibold text-amber-950">Resend is not connected</h2><p className="mt-2 text-sm text-amber-800">Connect a Resend integration before creating an email automation that can be activated.</p><Link href="/dashboard/integrations" className="mt-4 inline-flex rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white">Connect Resend</Link></div>
      ) : <AutomationCreateForm templates={templates} />}
    </div>
  );
}
