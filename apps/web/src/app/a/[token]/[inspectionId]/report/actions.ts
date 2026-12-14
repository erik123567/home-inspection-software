"use server";
import { agentInspection, agentFromToken } from "@/lib/agent-portal";
import { answerQuestion, type QaResult } from "@/lib/report-qa";
import { fullName } from "@/lib/format";

export async function askAgentReport(token: string, inspectionId: string, question: string, history: unknown): Promise<QaResult> {
  const access = await agentInspection(token, inspectionId);
  if (!access?.canSeeReport) return { error: "Report not found." };
  const agent = await agentFromToken(token);
  return answerQuestion(inspectionId, question, history, `agent: ${fullName(agent)}`);
}
