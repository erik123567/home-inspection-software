import { useQuery, useStatus } from "@powersync/react";
import { Link } from "expo-router";
import { FlatList, Pressable, Text, View } from "react-native";
import { address, dayKey, when } from "@/lib/format";
import { signOut } from "@/lib/auth";
import { colors, s } from "@/components/ui";

type Row = { id: string; status: string; scheduled_start: string | null; street: string; unit: string | null; city: string; state_code: string; postal_code: string; client: string | null; timezone: string | null };

export default function Jobs() {
  const status = useStatus();
  const since = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const { data } = useQuery<Row>(
    `SELECT i.id, i.status, i.scheduled_start, p.street, p.unit, p.city, p.state_code, p.postal_code, co.timezone,
            (SELECT c.first_name || ' ' || c.last_name FROM inspection_contacts ic JOIN contacts c ON c.id = ic.contact_id WHERE ic.inspection_id = i.id AND ic.role = 'client' LIMIT 1) AS client
     FROM inspections i JOIN properties p ON p.id = i.property_id LEFT JOIN companies co ON co.id = i.company_id
     WHERE i.status <> 'cancelled' AND (i.scheduled_start IS NULL OR i.scheduled_start >= ?)
     ORDER BY i.scheduled_start`, [since]);
  const pending = useQuery<{ n: number }>("SELECT count(*) AS n FROM media WHERE upload_state <> 'uploaded'").data[0]?.n ?? 0;
  const today = dayKey(new Date().toISOString(), data[0]?.timezone);

  return (
    <View style={s.screen}>
      <View style={[s.row, { justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8, backgroundColor: status.connected ? "#ecfdf5" : "#fffbeb" }]}>
        <Text style={s.muted}>
          {status.connected ? "Online" : "Offline: changes are saved on this phone"}{pending ? ` · ${pending} photo${pending === 1 ? "" : "s"} to upload` : ""}
          {!status.hasSynced ? " · first sync…" : ""}
        </Text>
        <Pressable onPress={signOut}><Text style={s.muted}>Sign out</Text></Pressable>
      </View>
      <FlatList
        data={data}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        ListEmptyComponent={<Text style={[s.muted, { textAlign: "center", marginTop: 40 }]}>No upcoming inspections assigned to you.</Text>}
        renderItem={({ item, index }) => {
          const day = item.scheduled_start ? dayKey(item.scheduled_start, item.timezone) : "";
          const prevDay = index > 0 && data[index - 1]!.scheduled_start ? dayKey(data[index - 1]!.scheduled_start!, item.timezone) : null;
          return (
            <View style={{ gap: 6 }}>
              {day !== prevDay && <Text style={[s.label, { marginTop: index ? 8 : 0 }]}>{day === today ? "TODAY" : item.scheduled_start ? when(item.scheduled_start, item.timezone).split(",").slice(0, 2).join(",").toUpperCase() : "UNSCHEDULED"}</Text>}
              <Link href={`/inspection/${item.id}`} asChild>
                <Pressable style={({ pressed }) => [s.card, pressed && { opacity: 0.7 }]}>
                  <Text style={s.h2}>{address(item)}</Text>
                  <Text style={s.muted}>{when(item.scheduled_start, item.timezone)} · {item.client ?? "No client"}</Text>
                  <Text style={{ fontSize: 12, color: item.status === "published" ? colors.success : item.status === "in_progress" ? colors.amber : colors.muted }}>{item.status.replace("_", " ")}</Text>
                </Pressable>
              </Link>
            </View>
          );
        }}
      />
    </View>
  );
}
