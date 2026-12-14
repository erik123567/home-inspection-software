"use server";
import type { RepairLine } from "@his/shared";
import { agentInspection } from "@/lib/agent-portal";
import { saveRepairRequest } from "@/lib/repairs";
import { fullName } from "@/lib/format";

export async function saveAgentRepairs(token: string, inspectionId: string, lines: RepairLine[], notes: string): Promise<{ error?: string }> {
  const access = await agentInspection(token, inspectionId);
  if (!access?.canSeeReport) return { error: "Not available" };
  try {
    await saveRepairRequest(inspectionId, lines, notes, `agent: ${fullName(access.agent)}`);
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't save" };
  }
}
