"use server";
import { revalidatePath } from "next/cache";
import { importContactRows, type ContactImportResult } from "@/lib/imports";

export async function importContacts(json: string, dryRun: boolean): Promise<ContactImportResult> {
  try {
    const result = await importContactRows(JSON.parse(json), dryRun);
    if (!dryRun && !result.error) revalidatePath("/contacts");
    return result;
  } catch (e) {
    return { created: 0, updated: 0, unchanged: 0, agencies: 0, error: (e as Error).message };
  }
}
