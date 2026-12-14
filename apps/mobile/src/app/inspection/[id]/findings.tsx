import { useState } from "react";
import { Alert, FlatList, Image, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useQuery } from "@powersync/react";
import { acceptFinding, dismissFinding, photoIds, requestProcessing, type Finding } from "@/lib/capture";
import { Button, colors, s, SEVERITY } from "@/components/ui";

type Row = Finding & { item_name: string | null; section_name: string | null; section_order: number | null; item_order: number | null };
type Session = { id: string; mode: string; status: string; error: string | null; findings: number | null; started_at: string };
type Item = { id: string; name: string; section: string };

/** Review what the AI made of a hands-free walk or a rapid-fire pass: add, move or dismiss each finding. */
export default function Findings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sessions = useQuery<Session>("SELECT id, mode, status, error, findings, started_at FROM capture_sessions WHERE inspection_id = ? ORDER BY started_at DESC LIMIT 10", [id]).data;
  const rows = useQuery<Row>(
    `SELECT a.*, i.name AS item_name, sec.name AS section_name, sec.sort_order AS section_order, i.sort_order AS item_order
     FROM ai_suggestions a LEFT JOIN report_items i ON i.id = a.report_item_id LEFT JOIN report_sections sec ON sec.id = i.section_id
     WHERE a.inspection_id = ? AND a.capture_session_id IS NOT NULL AND a.decision = 'pending'
     ORDER BY a.report_item_id IS NULL DESC, sec.sort_order, i.sort_order`, [id]).data;
  const media = useQuery<{ id: string; device_path: string | null }>("SELECT id, device_path FROM media WHERE inspection_id = ? AND kind = 'photo'", [id]).data;
  const items = useQuery<Item>(
    `SELECT i.id, i.name, sec.name AS section FROM report_items i JOIN report_sections sec ON sec.id = i.section_id JOIN reports r ON r.id = sec.report_id
     WHERE r.inspection_id = ? ORDER BY sec.sort_order, i.sort_order`, [id]).data;
  const [picking, setPicking] = useState<Row | null>(null);
  const pathOf = (m: string) => media.find((x) => x.id === m)?.device_path;
  const placed = rows.filter((r) => r.report_item_id);
  const working = sessions.filter((x) => x.status === "submitted" || x.status === "processing" || x.status === "recording");
  const failed = sessions.filter((x) => x.status === "failed");

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: "Review findings" }} />
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        ListHeaderComponent={
          <View style={{ gap: 8 }}>
            {working.map((w) => (
              <View key={w.id} style={[s.card, { backgroundColor: "#eff6ff" }]}>
                <Text style={s.text}>{w.mode === "handsfree" ? "Hands-free walk" : "Rapid-fire photos"}: {w.status === "recording" ? "still recording" : "sorting your findings… (needs the recordings to upload)"}</Text>
                {w.status === "submitted" && <Pressable onPress={() => requestProcessing(w.id)}><Text style={{ color: colors.primary, marginTop: 4 }}>Check again</Text></Pressable>}
              </View>
            ))}
            {failed.map((f) => <View key={f.id} style={[s.card, { backgroundColor: "#fef2f2" }]}><Text style={s.text}>Couldn't sort a session: {f.error}</Text></View>)}
            {placed.length > 1 && <Button title={`Add all ${placed.length} placed findings`} onPress={() => Alert.alert("Add all placed findings?", "Each goes on the item shown, with its photos. You can still edit them in the report.", [
              { text: "Cancel", style: "cancel" }, { text: "Add all", onPress: async () => { for (const r of placed) await acceptFinding(r); } }])} />}
          </View>
        }
        ListEmptyComponent={!working.length ? <Text style={[s.muted, { textAlign: "center", marginTop: 40 }]}>Nothing to review. Findings from hands-free and rapid-fire show up here.</Text> : undefined}
        renderItem={({ item: r }) => {
          const sev = SEVERITY[r.severity ?? "info"];
          const pics = photoIds(r).map(pathOf).filter((x): x is string => !!x);
          return (
            <View style={[s.card, { gap: 6 }]}>
              <Pressable onPress={() => setPicking(r)}>
                <Text style={[s.muted, { fontSize: 12 }, !r.report_item_id && { color: colors.danger, fontWeight: "600" }]}>
                  {r.report_item_id ? `${r.section_name} › ${r.item_name}  (change)` : "⚠ Choose the item for this finding"}
                </Text>
              </Pressable>
              <View style={[s.row, { gap: 6 }]}>
                {sev && <View style={{ backgroundColor: sev.bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}><Text style={{ color: sev.fg, fontSize: 12, fontWeight: "600" }}>{sev.label}</Text></View>}
                {r.library_comment_id && <Text style={[s.muted, { fontSize: 12 }]}>From your library</Text>}
              </View>
              <Text style={[s.text, { fontWeight: "600" }]}>{r.suggested_title}</Text>
              <Text style={s.text}>{r.suggested_body}</Text>
              {r.location ? <Text style={[s.muted, { fontSize: 12 }]}>📍 {r.location}</Text> : undefined}
              {r.said ? <Text style={[s.muted, { fontSize: 12, fontStyle: "italic" }]}>You said: “{r.said}”</Text> : undefined}
              {pics.length > 0 && <ScrollView horizontal contentContainerStyle={{ gap: 6 }}>{pics.map((p) => <Image key={p} source={{ uri: p }} style={{ width: 96, height: 72, borderRadius: 6 }} />)}</ScrollView>}
              <View style={[s.row, { gap: 8, marginTop: 4 }]}>
                <View style={{ flex: 1 }}><Button title="Add to report" disabled={!r.report_item_id} onPress={() => acceptFinding(r)} /></View>
                <View style={{ flex: 1 }}><Button title="Dismiss" variant="secondary" onPress={() => dismissFinding(r)} /></View>
              </View>
            </View>
          );
        }}
      />
      <Modal visible={!!picking} animationType="slide" onRequestClose={() => setPicking(null)}>
        <View style={[s.screen, { paddingTop: 48 }]}>
          <View style={[s.row, { justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8 }]}>
            <Text style={s.h1}>Which item?</Text>
            <Pressable onPress={() => setPicking(null)}><Text style={{ color: colors.primary, fontSize: 16 }}>Cancel</Text></Pressable>
          </View>
          <FlatList data={items} keyExtractor={(i) => i.id} contentContainerStyle={{ padding: 16, gap: 4 }}
            renderItem={({ item: i }) => (
              <Pressable onPress={async () => { if (picking) await acceptFinding(picking, i.id); setPicking(null); }} style={[s.card, { paddingVertical: 10 }]}>
                <Text style={s.muted}>{i.section}</Text><Text style={s.text}>{i.name}</Text>
              </Pressable>
            )} />
        </View>
      </Modal>
    </View>
  );
}
