import { useRef, useState } from "react";
import { Alert, Image, Pressable, Text, View, useWindowDimensions } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useQuery } from "@powersync/react";
import * as ImagePicker from "expo-image-picker";
import { useKeepAwake } from "expo-keep-awake";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import { finishSession, saveClip, savePhoto, startSession } from "@/lib/capture";
import { nowIso } from "@/lib/ids";
import { Button, colors, s } from "@/components/ui";

type Photo = { id: string; device_path: string | null; taken_at: string | null };

/**
 * Rapid-fire: take every photo during the inspection without stopping to file them, then
 * go through them one by one and say what each shows. The AI files each into the right item.
 */
export default function RapidFire() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insp = useQuery<{ id: string; company_id: string }>("SELECT id, company_id FROM inspections WHERE id = ?", [id]).data[0];
  // Photos not on an item yet and not already talked about.
  const photos = useQuery<Photo>(
    `SELECT m.id, m.device_path, m.taken_at FROM media m
     WHERE m.inspection_id = ? AND m.kind = 'photo' AND m.report_item_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM voice_notes v WHERE v.photo_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM ai_suggestions a WHERE a.decision = 'pending' AND a.media_ids LIKE '%' || m.id || '%')
     ORDER BY m.taken_at, m.created_at`, [id]).data;
  const [talking, setTalking] = useState<{ sessionId: string; list: Photo[]; index: number; done: number } | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const rec = useAudioRecorderState(recorder, 250);
  const clipStart = useRef<string | null>(null);
  const { width } = useWindowDimensions();

  const shoot = async () => {
    if (!insp) return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert("Camera needed", "Allow camera access in Settings.");
    // Keep the camera coming back until you cancel.
    for (;;) {
      const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 });
      if (res.canceled) break;
      for (const a of res.assets) await savePhoto(insp, a.uri, a.width, a.height);
    }
  };
  const fromLibrary = async () => {
    if (!insp) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, allowsMultipleSelection: true });
    if (!res.canceled) for (const a of res.assets) await savePhoto(insp, a.uri, a.width, a.height);
  };

  const beginTalk = async () => {
    if (!insp || !photos.length) return;
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) return Alert.alert("Microphone needed", "Allow microphone access in Settings.");
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    const sessionId = await startSession(insp, "gallery");
    setTalking({ sessionId, list: [...photos], index: 0, done: 0 });
  };
  const pressIn = async () => {
    await recorder.prepareToRecordAsync();
    recorder.record();
    clipStart.current = nowIso();
  };
  const pressOut = async () => {
    if (!talking || !insp || !clipStart.current) return;
    const started = clipStart.current;
    clipStart.current = null;
    await recorder.stop();
    const photo = talking.list[talking.index];
    const saved = recorder.uri && photo
      ? await saveClip({ sessionId: talking.sessionId, companyId: insp.company_id, inspectionId: insp.id, uri: recorder.uri, startedAt: started, durationMs: Date.now() - new Date(started).getTime(), photoId: photo.id })
      : null;
    if (saved) next(true);
  };
  const next = (counted = false) => setTalking((t) => (t ? { ...t, index: t.index + 1, done: t.done + (counted ? 1 : 0) } : t));
  const finish = async () => {
    if (!talking) return;
    if (talking.done === 0) { setTalking(null); return; }
    await finishSession(talking.sessionId);
    router.replace(`/inspection/${id}/findings`);
  };

  if (talking) {
    const photo = talking.list[talking.index];
    if (!photo) return (
      <View style={[s.screen, { padding: 20, gap: 16, justifyContent: "center" }]}>
        <Stack.Screen options={{ title: "Rapid-fire" }} />
        <Text style={[s.h1, { textAlign: "center" }]}>That's all {talking.list.length} photos</Text>
        <Text style={[s.text, { textAlign: "center" }]}>You talked through {talking.done}. Finish to have them sorted into findings.</Text>
        <Button title="✓ Finish and sort" onPress={finish} />
      </View>
    );
    return (
      <View style={[s.screen, { padding: 12, gap: 12 }]}>
        <Stack.Screen options={{ title: `Photo ${talking.index + 1} of ${talking.list.length}`, headerBackVisible: false }} />
        {photo.device_path
          ? <Image source={{ uri: photo.device_path }} style={{ width: width - 24, height: (width - 24) * 0.75, borderRadius: 12, backgroundColor: "#000" }} resizeMode="contain" />
          : <View style={{ height: (width - 24) * 0.75, borderRadius: 12, backgroundColor: colors.border, alignItems: "center", justifyContent: "center" }}><Text style={s.muted}>Photo is on another device</Text></View>}
        <Text style={[s.muted, { textAlign: "center" }]}>Hold the button and say what this shows and where. Let go for the next photo.</Text>
        <Pressable onPressIn={pressIn} onPressOut={pressOut}
          style={{ backgroundColor: rec.isRecording ? colors.danger : colors.primary, borderRadius: 20, paddingVertical: 36, alignItems: "center" }}>
          <Text style={{ color: "#fff", fontSize: 22, fontWeight: "700" }}>{rec.isRecording ? `● ${Math.round(rec.durationMillis / 1000)}s` : "🎙 Hold to talk"}</Text>
        </Pressable>
        <View style={[s.row, { gap: 12 }]}>
          <View style={{ flex: 1 }}><Button title="Skip" variant="secondary" onPress={() => next()} /></View>
          <View style={{ flex: 1 }}><Button title={`✓ Finish (${talking.done})`} onPress={finish} /></View>
        </View>
      </View>
    );
  }

  return (
    <View style={[s.screen, { padding: 20, gap: 16 }]}>
      <Stack.Screen options={{ title: "Rapid-fire photos" }} />
      <Text style={s.text}>1. Shoot everything as you go. The camera reopens after each photo until you cancel.</Text>
      <Button title="📷 Take photos" onPress={shoot} />
      <Button title="🖼 Add from library" variant="secondary" onPress={fromLibrary} />
      <Text style={[s.text, { marginTop: 12 }]}>2. When you're ready, go through them and say what each one shows.</Text>
      <Button title={`🎙 Talk through ${photos.length} photo${photos.length === 1 ? "" : "s"}`} disabled={!photos.length} onPress={beginTalk} />
      {photos.length > 0 && (
        <View style={[s.row, { flexWrap: "wrap", gap: 4 }]}>
          {photos.slice(0, 24).map((p) => p.device_path ? <Image key={p.id} source={{ uri: p.device_path }} style={{ width: 56, height: 42, borderRadius: 4 }} /> : null)}
          {photos.length > 24 && <Text style={s.muted}>+{photos.length - 24}</Text>}
        </View>
      )}
    </View>
  );
}
