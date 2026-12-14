"use server";
import { reportAccess } from "@/lib/report-access";
import { answerQuestion, type QaResult } from "@/lib/report-qa";

export async function askClientReport(token: string, question: string, history: unknown): Promise<QaResult> {
  if (!/^[a-f0-9]{36}$/.test(token)) return { error: "Report not found." };
  const access = await reportAccess(token, {});
  if (access.mode === "locked" || !access.inspectionId) return { error: "The report isn't available yet." };
  return answerQuestion(access.inspectionId, question, history, access.mode === "preview" ? "preview" : "client");
}
