import { createClient } from "@supabase/supabase-js";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Database } from "@his/db";

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL!;
export const POWERSYNC_URL = process.env.EXPO_PUBLIC_POWERSYNC_URL!;
export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "";

export const supabase = createClient<Database>(SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});
