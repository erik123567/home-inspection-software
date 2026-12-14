import { useState } from "react";
import { useQuery, useStatus } from "@powersync/react";
import { Link, useLocalSearchParams } from "expo-router";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import { publishReport, reportIssues } from "@/lib/report";
import { Button, colors, s } from "@/components/ui";

export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const status = useStatus();
  const report = useQuery<{ id: string; published_at: string | null }>("SELECT id, published_at FROM reports WHERE inspection_id = ?", [id]).data[0];
  const sections = useQuery<{ id: string; name: string; total: number; done: number; defects: number }>(
    `SELECT s.id, s.name,
       (SELECT count(*) FROM report_items i WHERE i.section_id = s.id) AS total,
       (SELECT count(*) FROM report_items i WHERE i.section_id = s.id AND i.rating IS NOT NULL) AS done,
       (SELECT count(*) FROM item_comments c JOIN report_items i ON i.id = c.report_item_id WHERE i.section_id = s.id AND c.severity IN ('deficiency', 'safety')) AS defects
     FROM report_sections s WHERE s.report_id = ? ORDER BY s.sort_order`, [report?.id ?? ""]).data;
  const [busy, setBusy] = useState(false);
  if (!report) return null;
  const total = sections.reduce((t, x) => t + x.total, 0);
  const done = sections.reduce((t, x) => t + x.done, 0);

  return (
    <View style={s.screen}>
      <FlatList
        data={sections}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        ListHeaderComponent={<Text style={[s.muted, { marginBottom: 4 }]}>{done} of {total} items rated{report.published_at ? " · published" : ""}</Text>}
        renderItem={({ item }) => (
          <Link href={`/inspection/${id}/section/${item.id}`} asChild>
            <Pressable style={({ pressed }) => [s.card, s.row, { justifyContent: "space-between" }, pressed && { opacity: 0.7 }]}>
              <Text style={[s.text, { flex: 1 }]}>{item.name}</Text>
              {item.defects > 0 && <Text style={{ color: colors.danger, fontSize: 12 }}>{item.defects} defect{item.defects === 1 ? "" : "s"}</Text>}
              <Text style={[s.muted, item.done === item.total && { color: colors.success }]}>{item.done}/{item.total}</Text>
            </Pressable>
          </Link>
        )}
        ListFooterComponent={
          <View style={{ marginTop: 12, gap: 8 }}>
            <Button title={busy ? "Publishing…" : report.published_at ? "Re-publish report" : "Publish report"} disabled={busy || !status.connected}
              onPress={async () => {
                const publish = async () => {
                  setBusy(true);
                  const res = await publishReport(report.id, id);
                  setBusy(false);
                  Alert.alert(res.error ? "Not published yet" : "Published", res.error ?? "The client gets the report once the agreement is signed and paid.");
                };
                const issues = await reportIssues(report.id);
                if (!issues.length) return publish();
                const shown = issues.slice(0, 6).map((x) => `${x.level === "error" ? "⛔" : "⚠️"} ${x.message}`).join("\n");
                const more = issues.length > 6 ? `\n…and ${issues.length - 6} more` : "";
                Alert.alert(`Check before publishing (${issues.length})`, shown + more, [
                  { text: "Fix first", style: "cancel" },
                  { text: "Publish anyway", style: "destructive", onPress: publish },
                ]);
              }} />
            {!status.connected && <Text style={[s.muted, { textAlign: "center" }]}>Publishing needs a connection. Everything else works offline.</Text>}
          </View>
        }
      />
    </View>
  );
}
