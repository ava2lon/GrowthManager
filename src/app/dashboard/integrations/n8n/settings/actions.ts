"use server";

import {revalidatePath} from "next/cache";
import {db} from "@/lib/db";
import {requireWorkspaceRole} from "@/lib/workspace";
import {n8nSettingsSchema} from "@/lib/n8n/validation";

type SaveN8nSettingsState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function saveN8nSettings(
  _previousState: SaveN8nSettingsState,
  formData: FormData,
): Promise<SaveN8nSettingsState> {
  const context = await requireWorkspaceRole("ADMIN");
  const parsed = n8nSettingsSchema.safeParse({
    syncEnabled: formData.get("syncEnabled") === "on",
    syncIntervalMinutes: Number(formData.get("syncIntervalMinutes")),
    retentionDays: Number(formData.get("retentionDays")),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Enter a sync interval from 5 to 10,080 minutes and retention from 1 to 365 days.",
    };
  }

  const settings = {
    syncEnabled: parsed.data.syncEnabled ?? false,
    syncIntervalMinutes: parsed.data.syncIntervalMinutes ?? 60,
    retentionDays: parsed.data.retentionDays ?? 30,
  };

  try {
    await db.$transaction(async (tx) => {
      const integration = await tx.integration.upsert({
        where: {
          workspaceId_provider: {
            workspaceId: context.workspace.id,
            provider: "n8n",
          },
        },
        create: {
          workspaceId: context.workspace.id,
          provider: "n8n",
          name: "n8n",
          status: "DISCONNECTED",
          ...settings,
        },
        update: settings,
        select: {id: true},
      });

      await tx.activityLog.create({
        data: {
          workspaceId: context.workspace.id,
          userId: context.userId,
          action: "integration.n8n_settings_updated",
          entityType: "integration",
          entityId: integration.id,
          metadata: {
            provider: "n8n",
            fields: ["syncEnabled", "syncIntervalMinutes", "retentionDays"],
          },
        },
      });
    });

    revalidatePath("/dashboard/integrations/n8n/settings");
    revalidatePath("/dashboard/integrations/n8n");

    return {status: "success", message: "n8n synchronization settings saved."};
  } catch (error) {
    console.error("[n8n-settings] Failed to save workspace settings", error);
    return {status: "error", message: "Settings could not be saved. Try again."};
  }
}
