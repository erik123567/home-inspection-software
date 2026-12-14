import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { connectSync, db } from "./powersync/db";
import { uploadPendingMedia } from "./media";

const AuthContext = createContext<{ session: Session | null; ready: boolean }>({ session: null, ready: false });
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    connectSync().catch((e) => console.warn("sync connect failed", e));
    // Retry photo uploads every 30 seconds while signed in.
    const t = setInterval(() => void uploadPendingMedia(), 30_000);
    void uploadPendingMedia();
    return () => clearInterval(t);
  }, [session]);

  return <AuthContext value={{ session, ready }}>{children}</AuthContext>;
}

export async function signOut() {
  await db.disconnectAndClear();
  await supabase.auth.signOut();
}
