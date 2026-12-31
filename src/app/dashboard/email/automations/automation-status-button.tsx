"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play, Archive, Loader2 } from "lucide-react";

type Status = "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";

export function AutomationStatusButton({ automationId, status, nextStatus }: {
  automationId: string;
  status: Status;
  nextStatus: "ACTIVE" | "PAUSED" | "ARCHIVED";
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function updateStatus() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/email/automations/${encodeURIComponent(automationId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const errorBody = payload && typeof payload === "object" && "error" in payload
          ? (payload as { error?: { message?: unknown } }).error
          : undefined;
        const message = typeof errorBody?.message === "string" ? errorBody.message : "Unable to update automation.";
        throw new Error(message);
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update automation.");
    } finally {
      setPending(false);
    }
  }

  const Icon = nextStatus === "ACTIVE" ? Play : nextStatus === "PAUSED" ? Pause : Archive;
  const label = nextStatus === "ACTIVE" ? "Activate" : nextStatus === "PAUSED" ? "Pause" : "Archive";

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={updateStatus}
        disabled={pending || status === "ARCHIVED"}
        title={label}
        aria-label={`${label} automation`}
        className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />}
      </button>
      {error && <span role="alert" className="max-w-48 text-right text-xs text-red-600">{error}</span>}
    </span>
  );
}
