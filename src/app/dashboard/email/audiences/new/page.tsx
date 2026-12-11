import Link from "next/link";
import {ArrowLeft, Save, Users, Filter, AlertCircle} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";

export default async function NewAudiencePage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  if (!canManage) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <AlertCircle size={48} className="mx-auto text-slate-400" />
          <h2 className="mt-4 text-xl font-semibold text-slate-900">Access denied</h2>
          <p className="mt-2 text-slate-500">Administrator access required to create audiences.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <Link href="/dashboard/email/audiences" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700 mb-4">
            <ArrowLeft size={16} /> Back to audiences
          </Link>
          <p className="text-xs font-bold tracking-widest text-emerald-600">EMAIL MARKETING</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Create Audience</h1>
          <p className="mt-2 text-sm text-slate-500">Build a contact list or dynamic segment for your campaigns.</p>
        </div>
      </div>

      <form id="audience-form" className="space-y-8">
        {/* Basic Info */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Basic Information</h2>
          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-slate-700">Audience Name *</label>
              <input
                type="text"
                id="name"
                name="name"
                required
                maxLength={200}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                placeholder="e.g., Newsletter Subscribers"
              />
            </div>
            <div>
              <label htmlFor="description" className="block text-sm font-medium text-slate-700">Description</label>
              <textarea
                id="description"
                name="description"
                rows={3}
                maxLength={2000}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                placeholder="Describe this audience for your team..."
              />
            </div>
          </div>
        </section>

        {/* Type Selection */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Audience Type</h2>
          <p className="mt-1 text-sm text-slate-500">Choose between a static list (manually managed) or dynamic segment (auto-updated based on rules).</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <label className="relative">
              <input type="radio" name="type" value="STATIC" defaultChecked className="sr-only peer" />
              <div className="rounded-2xl border-2 border-slate-200 p-6 text-center cursor-pointer transition peer-checked:border-emerald-500 peer-checked:bg-emerald-50">
                <Users size={32} className="mx-auto text-slate-400 peer-checked:text-emerald-500" />
                <h3 className="mt-3 font-semibold text-slate-900">Static List</h3>
                <p className="mt-1 text-sm text-slate-500">Manually add/remove contacts. Import from CSV or add individually.</p>
                <ul className="mt-3 text-sm text-slate-600 space-y-1 text-left">
                  <li>• Full control over membership</li>
                  <li>• Import contacts from CSV</li>
                  <li>• Add/remove via API or UI</li>
                </ul>
              </div>
            </label>
            <label className="relative">
              <input type="radio" name="type" value="DYNAMIC" className="sr-only peer" />
              <div className="rounded-2xl border-2 border-slate-200 p-6 text-center cursor-pointer transition peer-checked:border-purple-500 peer-checked:bg-purple-50">
                <Filter size={32} className="mx-auto text-slate-400 peer-checked:text-purple-500" />
                <h3 className="mt-3 font-semibold text-slate-900">Dynamic Segment</h3>
                <p className="mt-1 text-sm text-slate-500">Automatically include contacts matching rules (e.g., &quot;tag: VIP AND city: London&quot;).</p>
                <ul className="mt-3 text-sm text-slate-600 space-y-1 text-left">
                  <li>• Auto-updates in real-time</li>
                  <li>• Filter by tags, fields, activity</li>
                  <li>• No manual maintenance needed</li>
                </ul>
              </div>
            </label>
          </div>
        </section>

        {/* Dynamic Segment Rules (conditional) */}
        <section id="dynamic-rules" className="hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Segment Rules</h2>
          <p className="mt-1 text-sm text-slate-500">Define conditions to automatically include contacts. All conditions must match (AND logic).</p>
          <div className="mt-6 space-y-4" id="rules-container">
            <div className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked disabled className="h-4 w-4 text-emerald-600 rounded border-slate-300" />
                <span className="text-sm font-medium text-slate-700">Has email address</span>
              </label>
              <span className="ml-auto text-xs text-emerald-600 font-medium">Required</span>
            </div>
            <div className="flex items-center gap-4 p-4 rounded-xl border border-slate-200">
              <select className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500">
                <option value="">Select a condition...</option>
                <option value="tag_equals">Tag equals</option>
                <option value="tag_not_equals">Tag does not equal</option>
                <option value="field_equals">Custom field equals</option>
                <option value="field_contains">Custom field contains</option>
                <option value="subscribed">Is subscribed</option>
                <option value="opened_campaign">Opened campaign</option>
                <option value="clicked_campaign">Clicked campaign</option>
              </select>
              <input type="text" placeholder="Value" className="w-48 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500" />
              <button type="button" className="text-red-500 hover:text-red-700">Remove</button>
            </div>
          </div>
          <button type="button" id="add-rule" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-purple-600 hover:text-purple-700">
            <Filter size={14} /> Add another condition
          </button>
        </section>

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Link href="/dashboard/email/audiences" className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
            <ArrowLeft size={16} /> Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-500/20"
          >
            <Save size={16} /> Create Audience
          </button>
        </div>
      </form>

      <script dangerouslySetInnerHTML={{
        __html: `
          document.addEventListener('DOMContentLoaded', function() {
            const typeRadios = document.querySelectorAll('input[name="type"]');
            const dynamicRules = document.getElementById('dynamic-rules');
            
            typeRadios.forEach(radio => {
              radio.addEventListener('change', function() {
                dynamicRules.classList.toggle('hidden', this.value !== 'DYNAMIC');
              });
            });
            
            // Form submission
            document.getElementById('audience-form').addEventListener('submit', async function(e) {
              e.preventDefault();
              const formData = new FormData(this);
              const data = Object.fromEntries(formData);
              
              // Handle type - convert from radio
              data.type = document.querySelector('input[name="type"]:checked')?.value || 'STATIC';
              
              // For dynamic segments, we'd collect rules here
              // For now, just create the list
              
              try {
                const res = await fetch('/api/v1/email/lists', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify(data)
                });
                const result = await res.json();
                if (res.ok) {
                  window.location.href = '/dashboard/email/audiences/' + result.data.id;
                } else {
                  alert('Error: ' + (result.error?.message || 'Failed to create audience'));
                }
              } catch (err) {
                alert('Error: ' + err.message);
              }
            });
            
            // Add rule button
            document.getElementById('add-rule')?.addEventListener('click', function() {
              const container = document.getElementById('rules-container');
              const ruleDiv = document.createElement('div');
              ruleDiv.className = 'flex items-center gap-4 p-4 rounded-xl border border-slate-200';
              ruleDiv.innerHTML = \`
                <select className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500">
                  <option value="">Select a condition...</option>
                  <option value="tag_equals">Tag equals</option>
                  <option value="tag_not_equals">Tag does not equal</option>
                  <option value="field_equals">Custom field equals</option>
                  <option value="field_contains">Custom field contains</option>
                  <option value="subscribed">Is subscribed</option>
                  <option value="opened_campaign">Opened campaign</option>
                  <option value="clicked_campaign">Clicked campaign</option>
                </select>
                <input type="text" placeholder="Value" className="w-48 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500" />
                <button type="button" className="text-red-500 hover:text-red-700" onclick="this.closest('div').remove()">Remove</button>
              \`;
              container.appendChild(ruleDiv);
            });
          });
        `
      }} />
    </div>
  );
}
