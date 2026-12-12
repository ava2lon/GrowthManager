import Link from "next/link";
import {ArrowLeft, Save, Send, AlertCircle, CheckCircle} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function NewCampaignPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  if (!canManage) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <AlertCircle size={48} className="mx-auto text-slate-400" />
          <h2 className="mt-4 text-xl font-semibold text-slate-900">Access denied</h2>
          <p className="mt-2 text-slate-500">Administrator access required to create campaigns.</p>
        </div>
      </div>
    );
  }

  const [lists, templates, resendIntegration] = await Promise.all([
    db.emailList.findMany({
      where: {workspaceId: workspace.id, isActive: true},
      select: {id: true, name: true, contactCount: true},
      orderBy: {name: "asc"},
    }),
    db.emailTemplate.findMany({
      where: {workspaceId: workspace.id},
      select: {id: true, name: true, subject: true},
      orderBy: {name: "asc"},
    }),
    db.integration.findFirst({
      where: {workspaceId: workspace.id, provider: "resend", status: "CONNECTED"},
      select: {id: true},
    }),
  ]);

  if (!resendIntegration) {
    return (
      <div className="max-w-3xl mx-auto">
        <Link href="/dashboard/email/campaigns" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700 mb-6">
          <ArrowLeft size={16} /> Back to campaigns
        </Link>
        <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-8 text-center">
          <AlertCircle size={48} className="mx-auto text-amber-400" />
          <h2 className="mt-4 text-xl font-semibold text-amber-900">Email provider not connected</h2>
          <p className="mt-2 text-amber-700">Connect a Resend integration to create and send campaigns.</p>
          <Link href="/dashboard/integrations" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-amber-700">
            Go to Integrations
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <Link href="/dashboard/email/campaigns" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700 mb-4">
            <ArrowLeft size={16} /> Back to campaigns
          </Link>
          <p className="text-xs font-bold tracking-widest text-indigo-600">EMAIL MARKETING</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Create Campaign</h1>
          <p className="mt-2 text-sm text-slate-500">Build and schedule a new email campaign.</p>
        </div>
      </div>

      <form id="campaign-form" className="space-y-8">
        {/* Basic Info */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Basic Information</h2>
          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-slate-700">Campaign Name *</label>
              <input
                type="text"
                id="name"
                name="name"
                required
                maxLength={200}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                placeholder="e.g., Q4 Newsletter - Product Updates"
              />
            </div>
            <div>
              <label htmlFor="subject" className="block text-sm font-medium text-slate-700">Subject Line *</label>
              <input
                type="text"
                id="subject"
                name="subject"
                required
                maxLength={200}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                placeholder="Your subject line here"
              />
              <p className="mt-1 text-xs text-slate-500">Keep it under 50 characters for best open rates.</p>
            </div>
            <div>
              <label htmlFor="preheaderText" className="block text-sm font-medium text-slate-700">Preheader Text</label>
              <input
                type="text"
                id="preheaderText"
                name="preheaderText"
                maxLength={200}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                placeholder="Preview text shown in email clients"
              />
              <p className="mt-1 text-xs text-slate-500">Optional preview text displayed after the subject line.</p>
            </div>
          </div>
        </section>

        {/* Sender Settings */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Sender Settings</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fromName" className="block text-sm font-medium text-slate-700">From Name *</label>
              <input
                type="text"
                id="fromName"
                name="fromName"
                required
                maxLength={100}
                defaultValue="GrowthManager"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="fromEmail" className="block text-sm font-medium text-slate-700">From Email *</label>
              <input
                type="email"
                id="fromEmail"
                name="fromEmail"
                required
                maxLength={254}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                placeholder="noreply@yourdomain.com"
              />
            </div>
            <div>
              <label htmlFor="replyToEmail" className="block text-sm font-medium text-slate-700">Reply-To Email</label>
              <input
                type="email"
                id="replyToEmail"
                name="replyToEmail"
                maxLength={254}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                placeholder="support@yourdomain.com (optional)"
              />
            </div>
          </div>
        </section>

        {/* Audience */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Audience</h2>
          <div className="mt-6">
            <label htmlFor="listId" className="block text-sm font-medium text-slate-700">Select List</label>
            <select
              id="listId"
              name="listId"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">Choose a contact list...</option>
              {lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name} ({list.contactCount.toLocaleString()} contacts)
                </option>
              ))}
            </select>
            {lists.length === 0 && (
              <p className="mt-2 text-sm text-slate-500">No lists available. <Link href="/dashboard/email/audiences/new" className="text-indigo-600 hover:underline">Create one first</Link>.</p>
            )}
            <p className="mt-1 text-xs text-slate-500">Only subscribed contacts in the selected list will receive this campaign.</p>
          </div>
        </section>

        {/* Template */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Content</h2>
          <div className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Use Template (optional)</label>
              <select
                id="templateId"
                name="templateId"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">Start from scratch</option>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name} {template.subject && `— ${template.subject}`}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Email Content */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Email Content</h2>
          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="htmlContent" className="block text-sm font-medium text-slate-700">HTML Content *</label>
              <textarea
                id="htmlContent"
                name="htmlContent"
                required
                rows={15}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                placeholder="<html><body><h1>Hello &#123;&#123;contactFirstName&#125;&#125;,</h1><p>Your content here...</p></body></html>"
              />
              <p className="mt-1 text-xs text-slate-500">Use &#123;&#123;contactFirstName&#125;&#125;, &#123;&#123;contactLastName&#125;&#125;, &#123;&#123;contactEmail&#125;&#125; for personalization.</p>
            </div>
            <div>
              <label htmlFor="textContent" className="block text-sm font-medium text-slate-700">Plain Text Content</label>
              <textarea
                id="textContent"
                name="textContent"
                rows={10}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                placeholder="Hello {{contactFirstName}},\n\nYour content here..."
              />
              <p className="mt-1 text-xs text-slate-500">Optional plain-text version for email clients that don&apos;t support HTML.</p>
            </div>
          </div>
        </section>

        {/* Scheduling */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Scheduling</h2>
          <div className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Send Time</label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="sendMode" value="now" defaultChecked className="h-4 w-4 text-indigo-600 border-slate-300 focus:ring-indigo-500" />
                  <span className="text-sm text-slate-700">Send immediately</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="sendMode" value="schedule" className="h-4 w-4 text-indigo-600 border-slate-300 focus:ring-indigo-500" />
                  <span className="text-sm text-slate-700">Schedule for later</span>
                </label>
              </div>
            </div>
            <div id="schedule-fields" className="hidden">
              <label htmlFor="scheduledAt" className="block text-sm font-medium text-slate-700">Scheduled Date & Time</label>
              <input
                type="datetime-local"
                id="scheduledAt"
                name="scheduledAt"
                className="mt-1 block w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Link href="/dashboard/email/campaigns" className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
            <ArrowLeft size={16} /> Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20"
          >
            <Save size={16} /> Save as Draft
          </button>
          <button
            type="button"
            id="save-and-send"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-500/20"
          >
            <Send size={16} /> Save & Send Test
          </button>
        </div>
      </form>

      <script dangerouslySetInnerHTML={{
        __html: `
          document.addEventListener('DOMContentLoaded', function() {
            const sendModeRadios = document.querySelectorAll('input[name="sendMode"]');
            const scheduleFields = document.getElementById('schedule-fields');
            
            sendModeRadios.forEach(radio => {
              radio.addEventListener('change', function() {
                scheduleFields.classList.toggle('hidden', this.value !== 'schedule');
              });
            });
            
            // Form submission handlers
            document.getElementById('campaign-form').addEventListener('submit', async function(e) {
              e.preventDefault();
              const formData = new FormData(this);
              const data = Object.fromEntries(formData);
              
              if (data.sendMode === 'now') {
                delete data.scheduledAt;
              } else {
                data.scheduledAt = data.scheduledAt ? new Date(data.scheduledAt).toISOString() : null;
              }
              delete data.sendMode;
              
              try {
                const res = await fetch('/api/v1/email/campaigns', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify(data)
                });
                const result = await res.json();
                if (res.ok) {
                  window.location.href = '/dashboard/email/campaigns/' + result.data.id;
                } else {
                  alert('Error: ' + (result.error?.message || 'Failed to create campaign'));
                }
              } catch (err) {
                alert('Error: ' + err.message);
              }
            });
            
            document.getElementById('save-and-send').addEventListener('click', async function() {
              const form = document.getElementById('campaign-form');
              const formData = new FormData(form);
              const data = Object.fromEntries(formData);
              
              // First save as draft
              if (data.sendMode === 'now') {
                delete data.scheduledAt;
              } else {
                data.scheduledAt = data.scheduledAt ? new Date(data.scheduledAt).toISOString() : null;
              }
              delete data.sendMode;
              
              try {
                const res = await fetch('/api/v1/email/campaigns', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify(data)
                });
                const result = await res.json();
                if (!res.ok) {
                  alert('Error saving: ' + (result.error?.message || 'Failed'));
                  return;
                }
                
                // Then send test email to current user
                const testRes = await fetch('/api/v1/email/campaigns/' + result.data.id + '/send', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({testMode: true, testRecipients: []})
                });
                const testResult = await testRes.json();
                if (testRes.ok) {
                  alert('Test email sent! Check your inbox.');
                  window.location.href = '/dashboard/email/campaigns/' + result.data.id;
                } else {
                  alert('Campaign saved but test failed: ' + (testResult.error?.message || 'Unknown error'));
                  window.location.href = '/dashboard/email/campaigns/' + result.data.id;
                }
              } catch (err) {
                alert('Error: ' + err.message);
              }
            });
          });
        `
      }} />
    </div>
  );
}
