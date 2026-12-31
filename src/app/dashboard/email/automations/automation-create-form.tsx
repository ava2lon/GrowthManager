"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";

type TemplateOption = { id: string; name: string; subject: string | null };

const triggers = [
  ["CONTACT_SUBSCRIBED", "Contact subscribed"],
  ["CONTACT_ADDED_TO_LIST", "Contact added to list"],
  ["CONTACT_TAG_ADDED", "Contact tag added"],
  ["FORM_SUBMITTED", "Form submitted"],
  ["WEBSITE_VISIT", "Website visit"],
  ["CAMPAIGN_OPENED", "Campaign opened"],
  ["CAMPAIGN_CLICKED", "Campaign clicked"],
  ["DEAL_STAGE_CHANGED", "Deal stage changed"],
  ["CUSTOM_EVENT", "Custom event"],
] as const;

export function AutomationCreateForm({ templates }: { templates: TemplateOption[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const triggerType = String(form.get("triggerType") ?? "");
    const templateId = String(form.get("templateId") ?? "").trim();
    const fromEmail = String(form.get("fromEmail") ?? "").trim();
    const fromName = String(form.get("fromName") ?? "").trim();
    const subject = String(form.get("subject") ?? "").trim();
    const htmlContent = String(form.get("htmlContent") ?? "").trim();
    const textContent = String(form.get("textContent") ?? "").trim();

    try {
      if (!name || !fromEmail || !subject || !htmlContent) throw new Error("Name, sender email, subject, and HTML content are required.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) throw new Error("Enter a valid sender email address.");
      const response = await fetch("/api/v1/email/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name,
          description: description || undefined,
          triggerType,
          triggerConfig: {},
          actionsJson: [{
            type: "SEND_EMAIL",
            config: { fromEmail, fromName: fromName || undefined, subject, htmlContent, textContent: textContent || undefined, ...(templateId ? { templateId } : {}) },
          }],
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = payload && typeof payload === "object" && "error" in payload
          ? String(((payload as { error?: { message?: unknown } }).error)?.message ?? "Could not create automation.")
          : "Could not create automation.";
        throw new Error(message);
      }
      const data = payload && typeof payload === "object" && "data" in payload ? (payload as { data?: { id?: unknown } }).data : undefined;
      if (!data || typeof data.id !== "string") throw new Error("Automation was saved, but the server did not return its identifier. Refresh the automation list.");
      router.push(`/dashboard/email/automations/${encodeURIComponent(data.id)}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create automation.");
    } finally {
      setPending(false);
    }
  }

  const inputClass = "mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-pink-500 focus:outline-none focus:ring-1 focus:ring-pink-500";

  return (
    <form onSubmit={submit} className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">Trigger</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Automation name<input name="name" required maxLength={200} className={inputClass} /></label>
          <label className="text-sm font-medium text-slate-700">Trigger<select name="triggerType" required className={inputClass}>{triggers.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Description<textarea name="description" rows={2} maxLength={2000} className={inputClass} /></label>
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">Send email action</h2>
        <p className="mt-1 text-sm text-slate-500">The workflow sends this email when its trigger fires and the automation is active.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">From name<input name="fromName" maxLength={100} defaultValue="GrowthManager" className={inputClass} /></label>
          <label className="text-sm font-medium text-slate-700">From email<input name="fromEmail" type="email" required maxLength={254} className={inputClass} /></label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Email template<select name="templateId" className={inputClass}><option value="">Use the content below</option>{templates.map(template => <option key={template.id} value={template.id}>{template.name}{template.subject ? ` — ${template.subject}` : ""}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Subject<input name="subject" required maxLength={200} className={inputClass} /></label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">HTML content<textarea name="htmlContent" required rows={8} className={inputClass + " font-mono"} /><span className="mt-1 block text-xs font-normal text-slate-500">Personalization variables such as {"{{contactFirstName}}"} and {"{{contactEmail}}"} are supported.</span></label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Plain-text content (optional)<textarea name="textContent" rows={5} className={inputClass + " font-mono"} /></label>
        </div>
      </section>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end"><button type="submit" disabled={pending} className="inline-flex items-center gap-2 rounded-xl bg-pink-600 px-5 py-3 text-sm font-semibold text-white hover:bg-pink-700 disabled:cursor-not-allowed disabled:opacity-60">{pending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Save draft automation</button></div>
    </form>
  );
}
