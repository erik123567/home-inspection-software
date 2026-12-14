import { Pressable, StyleSheet, Text, TextInput, View, type PressableProps, type TextInputProps, type ViewProps } from "react-native";

export const colors = {
  bg: "#f8fafc", card: "#ffffff", border: "#e2e8f0", text: "#0f172a", muted: "#64748b", primary: "#0f172a",
  danger: "#e11d48", success: "#059669", amber: "#d97706",
};

export const SEVERITY: Record<string, { label: string; bg: string; fg: string }> = {
  info: { label: "Info", bg: "#f1f5f9", fg: "#334155" },
  maintenance: { label: "Maintenance", bg: "#e0f2fe", fg: "#075985" },
  recommendation: { label: "Recommend", bg: "#fef3c7", fg: "#92400e" },
  deficiency: { label: "Deficiency", bg: "#ffe4e6", fg: "#9f1239" },
  safety: { label: "Safety", bg: "#dc2626", fg: "#ffffff" },
};

export function Card({ style, ...p }: ViewProps) {
  return <View {...p} style={[s.card, style]} />;
}

export function Button({ title, variant = "primary", style, ...p }: PressableProps & { title: string; variant?: "primary" | "secondary" | "danger" }) {
  return (
    <Pressable {...p} style={(st) => [s.btn, variant === "secondary" && s.btnSecondary, variant === "danger" && s.btnDanger, (st.pressed || p.disabled) && { opacity: 0.6 }, typeof style === "function" ? style(st) : style]}>
      <Text style={[s.btnText, variant === "secondary" && { color: colors.text }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress, activeColor = colors.primary }: { label: string; active?: boolean; onPress?: () => void; activeColor?: string }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, active && { backgroundColor: activeColor, borderColor: activeColor }]} hitSlop={4}>
      <Text style={[s.chipText, active && { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}

export function Field(p: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: 4 }}>
      {p.label && <Text style={s.label}>{p.label}</Text>}
      <TextInput placeholderTextColor={colors.muted} {...p} style={[s.input, p.multiline && { minHeight: 80, textAlignVertical: "top" }, p.style]} />
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 8 },
  h1: { fontSize: 22, fontWeight: "700", color: colors.text },
  h2: { fontSize: 17, fontWeight: "600", color: colors.text },
  text: { fontSize: 15, color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  label: { fontSize: 13, fontWeight: "600", color: colors.muted },
  btn: { backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10, alignItems: "center" },
  btnSecondary: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border },
  btnDanger: { backgroundColor: colors.danger },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 15 },
  chip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: "#fff" },
  chipText: { fontSize: 13, color: colors.text, fontWeight: "500" },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, backgroundColor: "#fff", color: colors.text },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
});
