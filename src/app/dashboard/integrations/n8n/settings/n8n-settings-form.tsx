"use client";

import {useActionState} from "react";
import {saveN8nSettings} from "./actions";

type SettingsState = {
  syncEnabled: boolean;
  syncIntervalMinutes: number;
  retentionDays: number;
};

type ActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

const initialActionState: ActionState = {status: "idle", message: ""};

export default function N8nSettingsForm({initialSettings}: {initialSettings: SettingsState}) {
  const [state, formAction, pending] = useActionState(saveN8nSettings, initialActionState);

  return (
    <form action={formAction} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="text-sm font-semibold text-slate-900">Synchronization</h2>

      <label htmlFor="n8n-sync-enabled" className="flex items-center gap-3">
        <input
          id="n8n-sync-enabled"
          type="checkbox"
          name="syncEnabled"
          value="on"
          defaultChecked={initialSettings.syncEnabled}
          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
        <span className="text-sm text-slate-700">Enable automatic workflow sync</span>
      </label>

      <label htmlFor="n8n-sync-interval" className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-slate-500">Sync interval (minutes)</span>
        <input
          id="n8n-sync-interval"
          name="syncIntervalMinutes"
          type="number"
          inputMode="numeric"
          min={5}
          max={10080}
          step={1}
          required
          defaultValue={initialSettings.syncIntervalMinutes}
          className="rounded border border-slate-300 px-3 py-2 text-sm"
        />
      </label>

      <label htmlFor="n8n-retention-days" className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-slate-500">Execution retention (days)</span>
        <input
          id="n8n-retention-days"
          name="retentionDays"
          type="number"
          inputMode="numeric"
          min={1}
          max={365}
          step={1}
          required
          defaultValue={initialSettings.retentionDays}
          className="rounded border border-slate-300 px-3 py-2 text-sm"
        />
      </label>

      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          aria-live="polite"
          className={state.status === "error" ? "text-sm text-red-700" : "text-sm text-emerald-700"}
        >
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save Settings"}
      </button>
    </form>
  );
}
