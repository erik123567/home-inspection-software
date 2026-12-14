import { PowerSyncDatabase, type Authenticator } from "@powersync/react-native";
import { AppSchema } from "./schema";
import { makeUploader } from "./upload";
import { supabase, POWERSYNC_URL } from "../supabase";

export const db = new PowerSyncDatabase({ schema: AppSchema, database: { dbFilename: "inspections.db" } });

class SupabaseAuthenticator implements Authenticator {
  async resolveCredentials(): Promise<string> {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) throw error ?? new Error("Not signed in");
    return data.session.access_token;
  }
  invalidateCredentials() {
    void supabase.auth.refreshSession();
  }
}

export async function connectSync() {
  await db.connect({ powerSyncEndpoint: POWERSYNC_URL, authenticator: new SupabaseAuthenticator(), upload: makeUploader(supabase) });
}
