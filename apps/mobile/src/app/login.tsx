import { useState } from "react";
import { KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { supabase } from "@/lib/supabase";
import { Button, Field, s, colors } from "@/components/ui";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError(error.message);
  };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[s.screen, { justifyContent: "center", padding: 24 }]}>
      <View style={{ gap: 14 }}>
        <Text style={s.h1}>Inspection HQ</Text>
        <Text style={s.muted}>Sign in with the account you use on the web.</Text>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        {error && <Text style={{ color: colors.danger }}>{error}</Text>}
        <Button title={busy ? "Signing in…" : "Sign in"} onPress={submit} disabled={busy || !email || !password} />
      </View>
    </KeyboardAvoidingView>
  );
}
