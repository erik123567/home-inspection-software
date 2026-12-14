"use server";
import type { RepairLine } from "@his/shared";
import { reportAccess } from "@/lib/report-access";
import { saveRepairRequest } from "@/lib/repairs";

export async function saveClientRepairs(token: string, lines: RepairLine[], notes: string): Promise<{ error?: string }> {
  if (!/^[a-f0-9]{36}$/.test(token)) return { error: "Not found" };
  // Only the client edits here; staff previews are read-only.
  const access = await reportAccess(token, {});
  if (access.mode !== "client" || !access.inspectionId) return { error: "The report isn't available yet." };
  try {
    await saveRepairRequest(access.inspectionId, lines, notes, "client");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't save" };
  }
}
