import { useState } from "react";
import { useQuery, usePowerSync } from "@powersync/react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Alert, FlatList, Image, Modal, Pressable, ScrollView, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import { addLibraryComment, decideSuggestion, readDataPlate, reviseComment, type AiSuggestion } from "@/lib/report";
import { deleteMedia, saveMedia } from "@/lib/media";
import { nowIso, uuid } from "@/lib/ids";
import { Button, Chip, Field, colors, s, SEVERITY } from "@/components/ui";
import { MarkupSvg, storedMarkup } from "@/components/markup";
import { REINSPECT_STATUS, type ReinspectStatus } from "@his/shared";

type Item = { id: string; name: string; rating: string | null; reinspect_status: string | null; reference: string | null; info_values: string | null; notes: string | null; template_item_id: string | null; report_id: string; company_id: string; inspection_id: string; info_fields: string | null };
type Comment = { id: string; title: string; body: string; severity: string; location: string | null; report_item_id: string };
type Lib = { id: string; title: string; body: string; severity: string; cost_low_cents: number | null; cost_high_cents: number | null; template_item_id: string | null };
type Media = { id: string; device_path: string | null; kind: string; upload_state: string; report_item_id: string; annotations: string | null };
type VoiceNote = { id: string; report_item_id: string; transcript: string | null; status: string };

const RE_COLOR: Record<ReinspectStatus, string> = { repaired: colors.success, partially_repaired: colors.amber, not_repaired: colors.danger, not_accessible: "#475569" };

const RATINGS = [
  { v: "inspected", l: "Inspected", c: colors.success },
  { v: "not_inspected", l: "Not inspected", c: "#475569" },
  { v: "not_present", l: "Not present", c: "#94a3b8" },
  { v: "deficient", l: "Deficient", c: colors.danger },
];

export default function SectionScreen() {
  const { sectionId } = useLocalSearchParams<{ id: string; sectionId: string }>();
  const section = useQuery<{ name: string; description: string | null }>("SELECT name, description FROM report_sections WHERE id = ?", [sectionId]).data[0];
  const items = useQuery<Item>(
    `SELECT ri.*, r.inspection_id, ti.info_fields FROM report_items ri JOIN reports r ON r.id = ri.report_id LEFT JOIN template_items ti ON ti.id = ri.template_item_id
     WHERE ri.section_id = ? ORDER BY ri.sort_order`, [sectionId]).data;
  const comments = useQuery<Comment>("SELECT c.* FROM item_comments c JOIN report_items i ON i.id = c.report_item_id WHERE i.section_id = ? ORDER BY c.sort_order", [sectionId]).data;
  const media = useQuery<Media>("SELECT m.id, m.device_path, m.kind, m.upload_state, m.report_item_id, m.annotations FROM media m JOIN report_items i ON i.id = m.report_item_id WHERE i.section_id = ? ORDER BY m.sort_order", [sectionId]).data;
  const notes = useQuery<VoiceNote>("SELECT v.id, v.report_item_id, v.transcript, v.status FROM voice_notes v JOIN report_items i ON i.id = v.report_item_id WHERE i.section_id = ? AND (v.source IS NULL OR v.source = 'voice') ORDER BY v.created_at", [sectionId]).data;
  const suggestions = useQuery<AiSuggestion>(
    "SELECT a.* FROM ai_suggestions a JOIN report_items i ON i.id = a.report_item_id WHERE i.section_id = ? AND a.decision = 'pending' ORDER BY a.confidence DESC", [sectionId]).data;
  const [picker, setPicker] = useState<Item | null>(null);

  return (
    <>
      <Stack.Screen options={{ title: section?.name ?? "Section" }} />
      <FlatList
        style={s.screen}
        data={items}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 60 }}
        ListHeaderComponent={section?.description ? <Text style={[s.muted, { fontSize: 12 }]}>{section.description}</Text> : undefined}
        renderItem={({ item }) => (
          <ItemCard item={item} comments={comments.filter((c) => c.report_item_id === item.id)} media={media.filter((m) => m.report_item_id === item.id)}
            notes={notes.filter((n) => n.report_item_id === item.id)} suggestions={suggestions.filter((x) => x.report_item_id === item.id)} onAddComment={() => setPicker(item)} />
        )}
      />
      <CommentPicker item={picker} onClose={() => setPicker(null)} />
    </>
  );
}

function ItemCard({ item, comments, media, notes, suggestions, onAddComment }: {
  item: Item; comments: Comment[]; media: Media[]; notes: VoiceNote[]; suggestions: AiSuggestion[]; onAddComment: () => void;
}) {
  const db = usePowerSync();
  const fields = JSON.parse(item.info_fields ?? "[]") as { label: string; options: string[] }[];
  const info = JSON.parse(item.info_values ?? "{}") as Record<string, string>;
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const rec = useAudioRecorderState(recorder);

  const setRating = (v: string) => db.execute("UPDATE report_items SET rating = ? WHERE id = ?", [item.rating === v ? null : v, item.id]);
  const setInfo = (label: string, value: string) => db.execute("UPDATE report_items SET info_values = ? WHERE id = ?", [JSON.stringify({ ...info, [label]: info[label] === value ? "" : value }), item.id]);

  const takePhoto = async (fromLibrary: boolean) => {
    const perm = fromLibrary ? await ImagePicker.requestMediaLibraryPermissionsAsync() : await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission needed", "Allow camera/photos access in Settings.");
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images", "videos"], quality: 0.7, allowsMultipleSelection: fromLibrary, videoMaxDuration: 60 };
    const res = fromLibrary ? await ImagePicker.launchImageLibraryAsync(opts) : await ImagePicker.launchCameraAsync(opts);
    if (res.canceled) return;
    for (const a of res.assets) {
      await saveMedia({ companyId: item.company_id, inspectionId: item.inspection_id, reportItemId: item.id, sourceUri: a.uri,
        kind: a.type === "video" ? "video" : "photo", width: a.width, height: a.height, durationMs: a.duration ?? null,
        ext: a.type === "video" ? "mp4" : "jpg" });
    }
  };

  const toggleVoice = async () => {
    if (rec.isRecording) {
      await recorder.stop();
      if (!recorder.uri) return;
      const mediaId = await saveMedia({ companyId: item.company_id, inspectionId: item.inspection_id, reportItemId: item.id, sourceUri: recorder.uri, kind: "audio", durationMs: rec.durationMillis, ext: "m4a" });
      // Picked up by the AI matcher once uploaded: transcript -> suggested comments from your library.
      await db.execute("INSERT INTO voice_notes (id, company_id, inspection_id, report_item_id, media_id, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)",
        [uuid(), item.company_id, item.inspection_id, item.id, mediaId, nowIso()]);
      return;
    }
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission needed", "Allow microphone access in Settings.");
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  };

  return (
    <View style={s.card}>
      <Text style={s.h2}>{item.name}</Text>
      <View style={[s.row, { flexWrap: "wrap" }]}>
        {item.reference
          ? (Object.keys(REINSPECT_STATUS) as ReinspectStatus[]).map((k) => (
            <Chip key={k} label={REINSPECT_STATUS[k].label} active={item.reinspect_status === k} activeColor={RE_COLOR[k]}
              onPress={() => db.execute("UPDATE report_items SET reinspect_status = ?, updated_at = ? WHERE id = ?", [item.reinspect_status === k ? null : k, nowIso(), item.id])} />
          ))
          : RATINGS.map((r) => <Chip key={r.v} label={r.l} active={item.rating === r.v} activeColor={r.c} onPress={() => setRating(r.v)} />)}
      </View>
      {item.reference ? (
        <View style={{ backgroundColor: "#f1f5f9", borderRadius: 8, padding: 10, gap: 2 }}>
          <Text style={[s.muted, { fontSize: 12, fontWeight: "600" }]}>ORIGINAL FINDING</Text>
          <Text style={s.text}>{item.reference}</Text>
        </View>
      ) : null}

      {fields.map((f) => (
        <View key={f.label} style={{ gap: 4 }}>
          <Text style={s.label}>{f.label}</Text>
          {f.options.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {f.options.map((o) => <Chip key={o} label={o} active={info[f.label] === o} onPress={() => setInfo(f.label, o)} />)}
            </ScrollView>
          ) : (
            <Field defaultValue={info[f.label] ?? ""} onEndEditing={(e) => db.execute("UPDATE report_items SET info_values = ? WHERE id = ?", [JSON.stringify({ ...info, [f.label]: e.nativeEvent.text }), item.id])} />
          )}
        </View>
      ))}

      {comments.map((c) => (
        <View key={c.id} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, gap: 6 }}>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <View style={{ backgroundColor: SEVERITY[c.severity]?.bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
              <Text style={{ color: SEVERITY[c.severity]?.fg, fontSize: 12, fontWeight: "600" }}>{SEVERITY[c.severity]?.label}</Text>
            </View>
            <Pressable onPress={() => db.execute("DELETE FROM item_comments WHERE id = ?", [c.id])}><Text style={s.muted}>Remove</Text></Pressable>
          </View>
          <Field key={`t${c.title}`} defaultValue={c.title} onEndEditing={(e) => db.execute("UPDATE item_comments SET title = ? WHERE id = ?", [e.nativeEvent.text, c.id])} style={{ fontWeight: "600" }} />
          <Field key={`b${c.body}`} defaultValue={c.body} multiline onEndEditing={(e) => db.execute("UPDATE item_comments SET body = ? WHERE id = ?", [e.nativeEvent.text, c.id])} />
          <Field key={`l${c.location}`} placeholder="Location (e.g. NE corner)" defaultValue={c.location ?? ""} onEndEditing={(e) => db.execute("UPDATE item_comments SET location = ? WHERE id = ?", [e.nativeEvent.text || null, c.id])} />
          <Field key={`r${c.body}${c.severity}`} placeholder="✨ Change it: tap the mic on the keyboard and say what to change" returnKeyType="send" blurOnSubmit
            onSubmitEditing={async (e) => {
              const text = e.nativeEvent.text.trim();
              if (!text) return;
              const r = await reviseComment(c, text, item.name);
              if (r.error) Alert.alert("Couldn't change it", r.error);
            }} style={{ fontSize: 13 }} />
        </View>
      ))}

      {notes.map((n) => (
        <Text key={n.id} style={[s.muted, { fontSize: 12, backgroundColor: "#f8fafc", padding: 8, borderRadius: 8 }]}>
          🎙 {n.transcript ? `“${n.transcript}”` : n.status === "failed" ? "Couldn't transcribe this voice note." : "Voice note: suggestions arrive once it uploads."}
        </Text>
      ))}

      {suggestions.map((sug) => (
        <View key={sug.id} style={{ borderWidth: 1, borderColor: "#ddd6fe", backgroundColor: "#f5f3ff", borderRadius: 10, padding: 10, gap: 6 }}>
          <View style={[s.row, { flexWrap: "wrap" }]}>
            <Text style={{ color: "#6d28d9", fontSize: 12, fontWeight: "600" }}>✨ Suggested</Text>
            <View style={{ backgroundColor: SEVERITY[sug.severity ?? "info"]?.bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
              <Text style={{ color: SEVERITY[sug.severity ?? "info"]?.fg, fontSize: 12, fontWeight: "600" }}>{SEVERITY[sug.severity ?? "info"]?.label}</Text>
            </View>
            <Text style={[s.muted, { fontSize: 12 }]}>{sug.library_comment_id ? "From your library" : "New wording"} · {Math.round((sug.confidence ?? 0) * 100)}%</Text>
          </View>
          <Text style={[s.text, { fontWeight: "600" }]}>{sug.suggested_title}</Text>
          <Text style={s.muted} numberOfLines={3}>{sug.suggested_body}</Text>
          {sug.location ? <Text style={[s.muted, { fontSize: 12 }]}>📍 {sug.location}</Text> : null}
          <View style={s.row}>
            <Chip label="Add to report" active activeColor={colors.success} onPress={() => decideSuggestion(sug, true)} />
            <Chip label="Dismiss" onPress={() => decideSuggestion(sug, false)} />
          </View>
        </View>
      ))}

      {media.length > 0 && (
        <ScrollView horizontal contentContainerStyle={{ gap: 6 }}>
          {media.map((m) => (
            <Pressable key={m.id} accessibilityLabel={m.kind === "photo" ? "Photo. Tap to mark up, hold for more" : undefined}
              onPress={() => { if (m.kind === "photo" && m.device_path) router.push(`/inspection/${item.inspection_id}/markup?mediaId=${m.id}`); }}
              onLongPress={() => Alert.alert(m.kind === "photo" ? "Photo" : "Delete?", undefined, [
              ...(m.kind === "photo" && m.device_path ? [{ text: "✏️ Mark up", onPress: () => router.push(`/inspection/${item.inspection_id}/markup?mediaId=${m.id}`) }] : []),
              ...(m.kind === "photo" ? [{ text: "🔎 Read data plate", onPress: async () => {
                const r = await readDataPlate(m, m.report_item_id);
                Alert.alert(r.error ? "Couldn't read it" : "Added", r.error ?? `${r.title}${r.recallsChecked ? "" : "\n\nRecalls weren't checked (the recall database didn't answer)."}`);
              } }] : []),
              { text: "Delete", style: "destructive" as const, onPress: () => deleteMedia(m.id) },
              { text: "Cancel", style: "cancel" as const },
            ])}>
              {m.kind === "photo" && m.device_path
                ? <Thumb uri={m.device_path} annotations={m.annotations} />
                : <View style={{ width: 96, height: 72, borderRadius: 6, backgroundColor: "#e2e8f0", alignItems: "center", justifyContent: "center" }}><Text style={s.muted}>{m.kind === "audio" ? "🎙 Voice" : "🎬 Video"}</Text></View>}
              {m.upload_state !== "uploaded" && <Text style={{ position: "absolute", top: 2, left: 4, fontSize: 10, color: "#fff" }}>⬆︎</Text>}
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View style={[s.row, { flexWrap: "wrap" }]}>
        <Chip label="＋ Comment" onPress={onAddComment} />
        <Chip label="📷 Photo" onPress={() => takePhoto(false)} />
        <Chip label="🖼 Library" onPress={() => takePhoto(true)} />
        <Chip label={rec.isRecording ? `■ Stop ${Math.round(rec.durationMillis / 1000)}s` : "🎙 Voice note"} active={rec.isRecording} activeColor={colors.danger} onPress={toggleVoice} />
      </View>
    </View>
  );
}

function CommentPicker({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const [q, setQ] = useState("");
  const lib = useQuery<Lib>(
    `SELECT * FROM comments_library WHERE (template_item_id = ? OR template_item_id IS NULL) AND (? = '' OR title LIKE ? OR body LIKE ?) ORDER BY template_item_id IS NULL, sort_order LIMIT 100`,
    [item?.template_item_id ?? "", q, `%${q}%`, `%${q}%`]).data;
  if (!item) return null;
  const add = async (l: Lib | null) => { await addLibraryComment(item.report_id, item.id, item.company_id, l); setQ(""); onClose(); };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[s.screen, { padding: 16, gap: 10 }]}>
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <Text style={s.h2}>{item.name}</Text>
          <Pressable onPress={onClose}><Text style={s.muted}>Close</Text></Pressable>
        </View>
        <Field placeholder="Search your comments" value={q} onChangeText={setQ} autoFocus />
        <FlatList
          data={lib}
          keyExtractor={(l) => l.id}
          contentContainerStyle={{ gap: 8 }}
          ListFooterComponent={<Button title="Write a custom comment" variant="secondary" onPress={() => add(null)} />}
          renderItem={({ item: l }) => (
            <Pressable onPress={() => add(l)} style={({ pressed }) => [s.card, pressed && { opacity: 0.7 }]}>
              <View style={s.row}>
                <View style={{ backgroundColor: SEVERITY[l.severity]?.bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                  <Text style={{ color: SEVERITY[l.severity]?.fg, fontSize: 12, fontWeight: "600" }}>{SEVERITY[l.severity]?.label}</Text>
                </View>
                <Text style={[s.text, { fontWeight: "600", flex: 1 }]}>{l.title}</Text>
              </View>
              <Text style={s.muted} numberOfLines={2}>{l.body}</Text>
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

/** Photo thumbnail with its markup drawn on top (cropped like the photo). */
function Thumb({ uri, annotations }: { uri: string; annotations: string | null }) {
  const a = storedMarkup(annotations);
  return (
    <View style={{ width: 96, height: 72, borderRadius: 6, overflow: "hidden", backgroundColor: "#e2e8f0" }}>
      <Image source={{ uri }} style={{ width: 96, height: 72 }} />
      {a && a.shapes.length > 0 && (
        <View style={{ position: "absolute", left: 0, top: (72 - 96 / a.aspect) / 2 }}>
          <MarkupSvg shapes={a.shapes} aspect={a.aspect} width={96} />
        </View>
      )}
    </View>
  );
}
