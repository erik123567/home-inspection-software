import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@his/db";

/**
 * Service-role client. Bypasses row-level security, so only use it in server code
 * that has already checked who may do what (public booking, signing, payment webhooks).
 */
export function createAdminClient() {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
