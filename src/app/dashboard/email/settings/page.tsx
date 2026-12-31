import Link from "next/link";
import {Send, Key, AlertCircle, CheckCircle} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function EmailSettingsPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  const resendIntegration = await db.integration.findFirst({
    where: {workspaceId: workspace.id, provider: "resend"},
    select: {id: true, status: true, name: true, lastValidatedAt: true, lastErrorCode: true, createdAt: true},
  });

  // Get email settings from workspace (could be stored in metadata or separate model)
  // For now, we'll show the integration status

  return (
    <div className="max-w-4xl">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-slate-600">EMAIL MARKETING</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Settings</h1>
          <p className="mt-2 text-sm text-slate-500">Configure email provider, defaults, and compliance settings.</p>
        </div>
      </div>

      {/* Email Provider Section */}
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Send size={20} /></span>
          <div>
            <h2 className="font-semibold text-slate-900">Email Provider</h2>
            <p className="text-sm text-slate-500">Configure your Resend integration for sending emails.</p>
          </div>
        </div>

        <div className="mt-6">
          {resendIntegration ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                <div className="flex items-center gap-3">
                  <span className={`grid size-10 place-items-center rounded-xl ${resendIntegration.status === "CONNECTED" ? "bg-emerald-50" : "bg-red-50"}`}>
                    {resendIntegration.status === "CONNECTED" ? (
                      <CheckCircle size={20} className="text-emerald-600" />
                    ) : (
                      <AlertCircle size={20} className="text-red-600" />
                    )}
                  </span>
                  <div>
                    <h3 className="font-medium text-slate-900">{resendIntegration.name}</h3>
                    <p className="text-sm text-slate-500">
                      Status: <span className={`font-medium ${resendIntegration.status === "CONNECTED" ? "text-emerald-600" : "text-red-600"}`}>
                        {resendIntegration.status}
                      </span>
                    </p>
                    {resendIntegration.lastValidatedAt && (
                      <p className="text-xs text-slate-400">Last validated: {new Date(resendIntegration.lastValidatedAt).toLocaleString()}</p>
                    )}
                    {resendIntegration.lastErrorCode && (
                      <p className="text-xs text-red-600">Last error: {resendIntegration.lastErrorCode}</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  {canManage && resendIntegration.status === "CONNECTED" && (
                    <Link href="/dashboard/integrations" className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 transition">
                      <Key size={14} /> Manage Credentials
                    </Link>
                  )}
                  {canManage && resendIntegration.status !== "CONNECTED" && (
                    <Link href="/dashboard/integrations" className="inline-flex items-center gap-2 rounded-lg bg-red-100 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-200 transition">
                      <AlertCircle size={14} /> Reconnect
                    </Link>
                  )}
                </div>
              </div>

              {resendIntegration.status === "CONNECTED" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h4 className="font-medium text-slate-900">Connected Features</h4>
                  <ul className="mt-2 space-y-1 text-sm text-slate-600 list-disc list-inside">
                    <li>Email campaign sending with delivery tracking</li>
                    <li>Automated workflows and triggered emails</li>
                    <li>Real-time webhook events (delivered, bounced, opened, clicked)</li>
                    <li>Unsubscribe handling and suppression lists</li>
                    <li>Double opt-in confirmation flows</li>
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <AlertCircle size={32} className="mx-auto text-slate-400" />
              <h3 className="mt-3 font-medium text-slate-900">No email provider connected</h3>
              <p className="mt-1 text-sm text-slate-500">Connect Resend to start sending email campaigns.</p>
              {canManage && (
                <Link href="/dashboard/integrations" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
                  <Key size={14} /> Connect Resend
                </Link>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <AlertCircle size={20} className="mt-0.5 shrink-0 text-amber-700" />
          <div>
            <h2 className="font-semibold text-amber-950">Advanced email settings are not configurable yet</h2>
            <p className="mt-1 text-sm text-amber-900">
              Sender defaults, consent and tracking preferences, retention policies, and test-email actions
              are not currently backed by persistent workspace settings. They are intentionally not shown as
              editable controls so the dashboard does not imply that changes are being saved.
            </p>
            <p className="mt-2 text-sm text-amber-900">
              Manage provider credentials in Integrations. Configure sender identity and domain verification
              in your Resend account until persistent workspace settings are implemented.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function SettingToggle({label, description, defaultChecked, disabled}: {label: string; description: string; defaultChecked: boolean; disabled?: boolean}) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <label className="font-medium text-slate-900">{label}</label>
        <p className="text-sm text-slate-500">{description}</p>
      </div>
      <input
        type="checkbox"
        defaultChecked={defaultChecked}
        disabled={disabled}
        className="h-5 w-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
      />
    </div>
  );
}
