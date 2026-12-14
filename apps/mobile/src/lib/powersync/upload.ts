import { UpdateType, type CrudEntry, type UploadMutationsOptions } from "@powersync/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { UPLOADABLE } from "./schema";

// Postgres errors that will never succeed on retry (bad data, constraint, permission).
// Those are dropped and logged so one bad row can't block the whole upload queue.
const FATAL = [/^22...$/, /^23...$/, /^42501$/];

export function toPostgres(table: string, data: Record<string, unknown>) {
  const conv = UPLOADABLE[table] ?? {};
  const out: Record<string, unknown> = { ...data };
  for (const k of conv.booleans ?? []) if (k in out && out[k] != null) out[k] = Boolean(out[k]);
  for (const k of conv.json ?? []) {
    if (typeof out[k] === "string") {
      try { out[k] = JSON.parse(out[k] as string); } catch { /* keep as text */ }
    }
  }
  return out;
}

/** Uploads queued local writes to Supabase (PostgREST, under the user's row-level security). */
export function makeUploader(supabase: SupabaseClient, log: (msg: string) => void = console.warn) {
  async function applyOp(op: CrudEntry) {
    if (!UPLOADABLE[op.table]) return; // read-only on the phone
    const table = supabase.from(op.table);
    let result: { error: { code?: string; message: string } | null };
    if (op.op === UpdateType.PUT) result = await table.upsert({ ...toPostgres(op.table, op.opData ?? {}), id: op.id });
    else if (op.op === UpdateType.PATCH) result = await table.update(toPostgres(op.table, op.opData ?? {})).eq("id", op.id);
    else result = await table.delete().eq("id", op.id);
    if (result.error) {
      const code = result.error.code ?? "";
      if (FATAL.some((r) => r.test(code))) { log(`Dropping ${op.op} ${op.table}/${op.id}: ${result.error.message}`); return; }
      throw new Error(result.error.message);
    }
  }
  return async function upload({ database }: UploadMutationsOptions) {
    for (;;) {
      const tx = await database.getNextCrudTransaction();
      if (!tx) return;
      for (const op of tx.crud) await applyOp(op);
      await tx.complete();
    }
  };
}
