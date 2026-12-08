import Link from "next/link";
import {ArrowLeft, Save, FileText, AlertCircle} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";

export default async function NewTemplatePage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  if (!canManage) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <AlertCircle size={48} className="mx-auto text-slate-400" />
          <h2 className="mt-4 text-xl font-semibold text-slate-900">Access denied</h2>
          <p className="mt-2 text-slate-500">Administrator access required to create templates.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <Link href="/dashboard/email/templates" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700 mb-4">
            <ArrowLeft size={16} /> Back to templates
          </Link>
          <p className="text-xs font-bold tracking-widest text-purple-600">EMAIL MARKETING</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Create Template</h1>
          <p className="mt-2 text-sm text-slate-500">Build a reusable email template for campaigns and automations.</p>
        </div>
      </div>

      <form id="template-form" className="space-y-8">
        {/* Basic Info */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Basic Information</h2>
          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-slate-700">Template Name *</label>
              <input
                type="text"
                id="name"
                name="name"
                required
                maxLength={200}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                placeholder="e.g., Monthly Newsletter"
              />
            </div>
            <div>
              <label htmlFor="description" className="block text-sm font-medium text-slate-700">Description</label>
              <textarea
                id="description"
                name="description"
                rows={3}
                maxLength={2000}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                placeholder="Describe when to use this template..."
              />
            </div>
            <div>
              <label htmlFor="subject" className="block text-sm font-medium text-slate-700">Default Subject Line</label>
              <input
                type="text"
                id="subject"
                name="subject"
                maxLength={200}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                placeholder="Optional default subject (can be overridden in campaigns)"
              />
            </div>
          </div>
        </section>

        {/* Variables Documentation */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Available Variables</h2>
          <p className="mt-1 text-sm text-slate-500">Use these placeholders in your content. They'll be replaced with contact data when sending.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {key: "{{contactEmail}}", desc: "Contact's email address"},
              {key: "{{contactFirstName}}", desc: "Contact's first name"},
              {key: "{{contactLastName}}", desc: "Contact's last name"},
              {key: "{{contactFullName}}", desc: "Contact's full name"},
              {key: "{{contactCompany}}", desc: "Contact's company"},
              {key: "{{contactJobTitle}}", desc: "Contact's job title"},
              {key: "{{workspaceName}}", desc: "Your workspace name"},
              {key: "{{unsubscribeUrl}}", desc: "Unsubscribe link"},
              {key: "{{preferencesUrl}}", desc: "Email preferences link"},
            ].map((variable) => (
              <div key={variable.key} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <code className="font-mono text-sm text-purple-600">{variable.key}</code>
                <p className="text-xs text-slate-500 mt-1">{variable.desc}</p>
              </div>
            ))}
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
                rows={20}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500 font-mono"
                placeholder={<>&lt;!DOCTYPE html&gt;
&lt;html&gt;
&lt;head&gt;
  &lt;meta charset="utf-8"&gt;
  &lt;meta name="viewport" content="width=device-width, initial-scale=1.0"&gt;
&lt;/head&gt;
&lt;body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333;"&gt;
  &lt;table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; margin: 0 auto; padding: 20px;"&gt;
    &lt;tr&gt;
      &lt;td style="background: #ffffff; border-radius: 8px; padding: 40px;"&gt;
        &lt;h1 style="margin: 0 0 16px; font-size: 24px; color: #111827;"&gt;Hello {{contactFirstName}},&lt;/h1&gt;
        &lt;p style="margin: 0 0 24px; color: #4b5563;"&gt;Your content here...&lt;/p&gt;
        &lt;a href="#" style="display: inline-block; background: #4f46e5; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;"&gt;Call to Action&lt;/a&gt;
      &lt;/td&gt;
    &lt;/tr&gt;
    &lt;tr&gt;
      &lt;td style="padding: 20px; text-align: center;"&gt;
        &lt;p style="margin: 0; font-size: 12px; color: #9ca3af;"&gt;
          &lt;a href="{{unsubscribeUrl}}" style="color: #9ca3af;"&gt;Unsubscribe&lt;/a&gt; | 
          &lt;a href="{{preferencesUrl}}" style="color: #9ca3af;"&gt;Preferences&lt;/a&gt;
        &lt;/p&gt;
      &lt;/td&gt;
    &lt;/tr&gt;
  &lt;/table&gt;
&lt;/body&gt;
&lt;/html&gt;</>}
              />
            </div>
            <div>
              <label htmlFor="textContent" className="block text-sm font-medium text-slate-700">Plain Text Content</label>
              <textarea
                id="textContent"
                name="textContent"
                rows={12}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500 font-mono"
                placeholder={}
              />
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Link href="/dashboard/email/templates" className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
            <ArrowLeft size={16} /> Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-purple-700 focus:outline-none focus:ring-4 focus:ring-purple-500/20"
          >
            <Save size={16} /> Create Template
          </button>
        </div>
      </form>

      <script dangerouslySetInnerHTML={{
        __html: `
          document.addEventListener('DOMContentLoaded', function() {
            document.getElementById('template-form').addEventListener('submit', async function(e) {
              e.preventDefault();
              const formData = new FormData(this);
              const data = Object.fromEntries(formData);
              
              try {
                const res = await fetch('/api/v1/email/templates', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify(data)
                });
                const result = await res.json();
                if (res.ok) {
                  window.location.href = '/dashboard/email/templates/' + result.data.id;
                } else {
                  alert('Error: ' + (result.error?.message || 'Failed to create template'));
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
