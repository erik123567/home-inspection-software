import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useQuery } from "@powersync/react";
import * as ImagePicker from "expo-image-picker";
import { useKeepAwake } from "expo-keep-awake";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import { finishSession, saveClip, savePhoto, startSession } from "@/lib/capture";
import { nowIso } from "@/lib/ids";
import { Button, colors, s } from "@/components/ui";

const CLIP_MS = 90_000; // recordings are cut into short clips so each one uploads while you keep talking

/**
 * Hands-free walk-through: talk as you go, take photos when you want, and the AI sorts what you
 * said into findings on the right items. Nothing is added to the report until you review it.
 */
export default function HandsFree() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insp = useQuery<{ id: string; company_id: string }>("SELECT id, company_id FROM inspections WHERE id = ?", [id]).data[0];
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const rec = useAudioRecorderState(recorder, 500);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [clips, setClips] = useState(0);
  const [photos, setPhotos] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  const clipStart = useRef<string | null>(null);
  const busy = useRef(false);

  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);

  const beginClip = async () => {
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true, allowsBackgroundRecording: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    clipStart.current = nowIso();
  };
  /** Stops the current clip and saves it. Returns once it's stored on the phone. */
  const endClip = async (sid: string) => {
    if (!clipStart.current || !insp) return;
    const started = clipStart.current;
    clipStart.current = null;
    await recorder.stop();
    const duration = Date.now() - new Date(started).getTime();
    if (recorder.uri && await saveClip({ sessionId: sid, companyId: insp.company_id, inspectionId: insp.id, uri: recorder.uri, startedAt: started, durationMs: duration })) setClips((n) => n + 1);
  };
  const guarded = async (fn: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try { await fn(); } catch (e) { Alert.alert("Recording problem", e instanceof Error ? e.message : String(e)); } finally { busy.current = false; }
  };

  // Rotate clips while talking.
  useEffect(() => {
    if (!sessionId || paused) return;
    const t = setInterval(() => {
      if (clipStart.current && Date.now() - new Date(clipStart.current).getTime() > CLIP_MS) {
        void guarded(async () => { await endClip(sessionId); await beginClip(); });
      }
    }, 2000);
    return () => clearInterval(t);
  });

  const start = () => guarded(async () => {
    if (!insp) return;
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) { Alert.alert("Microphone needed", "Allow microphone access in Settings."); return; }
    const sid = await startSession(insp, "handsfree");
    setSessionId(sid); setStartedAt(Date.now());
    await beginClip();
  });

  const photo = () => guarded(async () => {
    if (!sessionId || !insp) return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { Alert.alert("Camera needed", "Allow camera access in Settings."); return; }
    // The camera takes over the microphone on most phones, so end the clip first and start a new one after.
    const wasTalking = !paused;
    if (wasTalking) await endClip(sessionId);
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 });
    if (!res.canceled) for (const a of res.assets) { await savePhoto(insp, a.uri, a.width, a.height); setPhotos((n) => n + 1); }
    if (wasTalking) await beginClip();
  });

  const togglePause = () => guarded(async () => {
    if (!sessionId) return;
    if (paused) { await beginClip(); setPaused(false); } else { await endClip(sessionId); setPaused(true); }
  });

  const finish = () => guarded(async () => {
    if (!sessionId) return;
    if (!paused) await endClip(sessionId);
    await finishSession(sessionId);
    router.replace(`/inspection/${id}/findings`);
  });

  const elapsed = startedAt ? Math.floor((Date.now() - startedAt) / 1000) : 0;
  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;

  if (!sessionId) return (
    <View style={[s.screen, { padding: 20, gap: 16, justifyContent: "center" }]}>
      <Stack.Screen options={{ title: "Hands-free" }} />
      <Text style={[s.h1, { textAlign: "center" }]}>Talk as you inspect</Text>
      <Text style={[s.text, { textAlign: "center" }]}>Say what you see as you walk: “Kitchen, no GFCI at the counter right of the sink.” Take photos whenever you want. When you finish, the AI sorts it into findings on the right items, using your comment library, with your photos attached. You review everything before it goes in the report.</Text>
      <Text style={[s.muted, { textAlign: "center" }]}>Works offline. It's processed once the recordings upload.</Text>
      <Button title="🎙 Start" onPress={start} />
    </View>
  );

  return (
    <View style={[s.screen, { padding: 20, gap: 20, justifyContent: "space-between" }]}>
      <Stack.Screen options={{ title: "Hands-free", headerBackVisible: false }} />
      <View style={{ alignItems: "center", gap: 8, marginTop: 24 }}>
        <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: paused ? colors.border : colors.danger, alignItems: "center", justifyContent: "center", opacity: rec.isRecording ? 1 : 0.6 }}>
          <Text style={{ color: "#fff", fontSize: 40 }}>{paused ? "⏸" : "🎙"}</Text>
        </View>
        <Text style={s.h1}>{paused ? "Paused" : "Listening"} · {clock}</Text>
        <Text style={s.muted}>{clips} clip{clips === 1 ? "" : "s"} saved · {photos} photo{photos === 1 ? "" : "s"}</Text>
      </View>
      <View style={{ gap: 12 }}>
        <Pressable onPress={photo} style={({ pressed }) => [{ backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 28, alignItems: "center" }, pressed && { opacity: 0.8 }]}>
          <Text style={{ color: "#fff", fontSize: 22, fontWeight: "700" }}>📷 Photo</Text>
        </Pressable>
        <View style={[s.row, { gap: 12 }]}>
          <View style={{ flex: 1 }}><Button title={paused ? "▶ Resume" : "⏸ Pause"} variant="secondary" onPress={togglePause} /></View>
          <View style={{ flex: 1 }}><Button title="✓ Finish" onPress={() => Alert.alert("Finish the walk-through?", "Your findings will be ready to review in a minute or two after the recordings upload.", [{ text: "Keep going", style: "cancel" }, { text: "Finish", onPress: finish }])} /></View>
        </View>
      </View>
    </View>
  );
}
