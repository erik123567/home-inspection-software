"use server";
import { revalidatePath } from "next/cache";
import { importCommentRows, type CommentImportResult } from "@/lib/imports";

export async function importComments(templateId: string, json: string, dryRun: boolean): Promise<CommentImportResult> {
  try {
    const result = await importCommentRows(templateId, JSON.parse(json), dryRun);
    if (!dryRun && !result.error) revalidatePath(`/templates/${templateId}`);
    return result;
  } catch (e) {
    return { sections: 0, items: 0, comments: 0, duplicates: 0, error: (e as Error).message };
  }
}
