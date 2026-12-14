import { Stack, Redirect, useSegments } from "expo-router";
import { PowerSyncContext } from "@powersync/react";
import { ActivityIndicator, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { db } from "@/lib/powersync/db";
import { AuthProvider, useAuth } from "@/lib/auth";

function Gate() {
  const { session, ready } = useAuth();
  const segments = useSegments();
  if (!ready) return <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator /></View>;
  const onLogin = segments[0] === "login";
  if (!session && !onLogin) return <Redirect href="/login" />;
  if (session && onLogin) return <Redirect href="/" />;
  return (
    <Stack screenOptions={{ headerTintColor: "#0f172a", headerBackButtonDisplayMode: "minimal" }}>
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="index" options={{ title: "Inspections" }} />
      <Stack.Screen name="inspection/[id]/index" options={{ title: "Inspection" }} />
      <Stack.Screen name="inspection/[id]/report" options={{ title: "Report" }} />
      <Stack.Screen name="inspection/[id]/section/[sectionId]" options={{ title: "Section" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <PowerSyncContext value={db}>
      <AuthProvider>
        <StatusBar style="dark" />
        <Gate />
      </AuthProvider>
    </PowerSyncContext>
  );
}
