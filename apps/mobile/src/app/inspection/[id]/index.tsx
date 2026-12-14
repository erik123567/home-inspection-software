import { useQuery } from "@powersync/react";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Linking, Platform, ScrollView, Text, View } from "react-native";
import { address, when } from "@/lib/format";
import { startReportLocally } from "@/lib/report";
import { Button, Card, s } from "@/components/ui";

const ROLE: Record<string, string> = { client: "Client", buyer_agent: "Buyer's agent", listing_agent: "Listing agent", attorney: "Attorney", other: "Other" };

export default function InspectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const i = useQuery<{ status: string; scheduled_start: string | null; access_notes: string | null; street: string; unit: string | null; city: string; state_code: string; postal_code: string; square_feet: number | null; year_built: number | null; foundation: string | null; timezone: string | null }>(
    `SELECT i.status, i.scheduled_start, i.access_notes, p.*, co.timezone FROM inspections i JOIN properties p ON p.id = i.property_id LEFT JOIN companies co ON co.id = i.company_id WHERE i.id = ?`, [id]).data[0];
  const people = useQuery<{ role: string; first_name: string; last_name: string; phone: string | null; email: string | null }>(
    "SELECT ic.role, c.first_name, c.last_name, c.phone, c.email FROM inspection_contacts ic JOIN contacts c ON c.id = ic.contact_id WHERE ic.inspection_id = ?", [id]).data;
  const services = useQuery<{ name: string }>("SELECT name FROM inspection_services WHERE inspection_id = ?", [id]).data;
  const report = useQuery<{ id: string }>("SELECT id FROM reports WHERE inspection_id = ?", [id]).data[0];
  if (!i) return null;
  const addr = address(i);
  const maps = Platform.OS === "ios" ? `maps:0,0?q=${encodeURIComponent(addr)}` : `geo:0,0?q=${encodeURIComponent(addr)}`;

  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Stack.Screen options={{ title: i.street }} />
      <Card>
        <Text style={s.h2}>{addr}</Text>
        <Text style={s.muted}>{when(i.scheduled_start, i.timezone)}</Text>
        <Text style={s.muted}>{services.map((x) => x.name).join(", ")}</Text>
        <Text style={s.muted}>{[i.square_feet && `${i.square_feet} sq ft`, i.year_built && `built ${i.year_built}`, i.foundation].filter(Boolean).join(" · ")}</Text>
        <Button title="Directions" variant="secondary" onPress={() => Linking.openURL(maps)} />
      </Card>
      {i.access_notes ? <Card style={{ backgroundColor: "#fffbeb" }}><Text style={s.label}>ACCESS</Text><Text style={s.text}>{i.access_notes}</Text></Card> : null}
      <Card>
        <Text style={s.label}>PEOPLE</Text>
        {people.map((p, k) => (
          <View key={k} style={{ gap: 2, paddingVertical: 4 }}>
            <Text style={s.text}>{p.first_name} {p.last_name} <Text style={s.muted}>· {ROLE[p.role]}</Text></Text>
            <View style={s.row}>
              {p.phone && <Text style={{ color: "#2563eb" }} onPress={() => Linking.openURL(`tel:${p.phone}`)}>Call</Text>}
              {p.phone && <Text style={{ color: "#2563eb" }} onPress={() => Linking.openURL(`sms:${p.phone}`)}>Text</Text>}
              {p.email && <Text style={{ color: "#2563eb" }} onPress={() => Linking.openURL(`mailto:${p.email}`)}>Email</Text>}
            </View>
          </View>
        ))}
      </Card>
      <Button title={report ? "Continue report" : "Start report"} onPress={async () => {
        await startReportLocally(id);
        router.push(`/inspection/${id}/report`);
      }} />
    </ScrollView>
  );
}
