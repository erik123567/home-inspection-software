import { useMemo, useRef, useState } from "react";
import { useQuery, usePowerSync } from "@powersync/react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Image, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { MARKUP_COLORS, type Shape } from "@his/shared";
import { MarkupSvg, storedMarkup } from "@/components/markup";
import { Button, Chip, Field, colors, s } from "@/components/ui";

type Tool = "arrow" | "ellipse" | "text";
type Photo = { id: string; device_path: string | null; width: number | null; height: number | null; annotations: string | null; caption: string | null };

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Draw arrows, circles and labels on a photo. Saved as the same markup the web editor uses. */
export default function MarkupScreen() {
  const { mediaId } = useLocalSearchParams<{ id: string; mediaId: string }>();
  const db = usePowerSync();
  const photo = useQuery<Photo>("SELECT id, device_path, width, height, annotations, caption FROM media WHERE id = ?", [mediaId]).data[0];
  if (!photo) return <View style={s.screen}><Stack.Screen options={{ title: "Mark up photo" }} /></View>;
  return <Editor key={photo.id} photo={photo} save={async (shapes, aspect, caption) => {
    await db.execute("UPDATE media SET annotations = ?, caption = ? WHERE id = ?",
      [shapes.length ? JSON.stringify({ v: 1, aspect, shapes }) : null, caption.trim() || null, photo.id]);
    router.back();
  }} />;
}

function Editor({ photo, save }: { photo: Photo; save: (shapes: Shape[], aspect: number, caption: string) => Promise<void> }) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const initial = useMemo(() => storedMarkup(photo.annotations), [photo.annotations]);
  const aspect = initial?.aspect ?? (photo.width && photo.height ? photo.width / photo.height : 4 / 3);
  // Fit the photo to the screen width, but keep tall photos from pushing the tools off screen.
  const width = Math.min(screenW, (screenH * 0.6) * aspect);
  const height = width / aspect;

  const [shapes, setShapes] = useState<Shape[]>(initial?.shapes ?? []);
  const [draft, setDraft] = useState<Shape | null>(null);
  const [tool, setTool] = useState<Tool>("arrow");
  const [color, setColor] = useState<string>(MARKUP_COLORS[0]);
  const [caption, setCaption] = useState(photo.caption ?? "");
  const [textAt, setTextAt] = useState<{ x: number; y: number } | null>(null);
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);

  // Gesture state lives in a ref so the responder (created once) always sees the current tool and color.
  const live = useRef({ tool, color, start: { x: 0, y: 0 }, width, height });
  live.current.tool = tool; live.current.color = color; live.current.width = width; live.current.height = height;

  const shapeFrom = (a: { x: number; y: number }, b: { x: number; y: number }): Shape | null => {
    const { tool: t, color: c } = live.current;
    if (t === "arrow") return { t: "arrow", x1: a.x, y1: a.y, x2: b.x, y2: b.y, c };
    if (t === "ellipse") return { t: "ellipse", x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y), c };
    return null;
  };

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => {
      const { width: w, height: h } = live.current;
      live.current.start = { x: clamp(e.nativeEvent.locationX / w), y: clamp(e.nativeEvent.locationY / h) };
    },
    onPanResponderMove: (_e, g) => {
      const { width: w, height: h, start } = live.current;
      setDraft(shapeFrom(start, { x: clamp(start.x + g.dx / w), y: clamp(start.y + g.dy / h) }));
    },
    onPanResponderRelease: (_e, g) => {
      const { width: w, height: h, start, tool: t } = live.current;
      setDraft(null);
      const moved = Math.hypot(g.dx, g.dy) > 12;
      if (t === "text") { setLabel(""); setTextAt(start); return; }
      if (!moved) return;
      const shape = shapeFrom(start, { x: clamp(start.x + g.dx / w), y: clamp(start.y + g.dy / h) });
      if (shape) setShapes((all) => [...all, shape].slice(0, 50));
    },
    onPanResponderTerminate: () => setDraft(null),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  const hint = tool === "text" ? "Tap where the label goes" : tool === "arrow" ? "Drag from the label toward the problem" : "Drag across the area to circle it";

  return (
    <View style={{ flex: 1, backgroundColor: "#0f172a" }}>
      <Stack.Screen options={{ title: "Mark up photo" }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 32 }} scrollEnabled={!draft}>
        <View style={{ width, height, alignSelf: "center" }} {...responder.panHandlers}>
          {photo.device_path && <Image source={{ uri: photo.device_path }} style={{ width, height }} resizeMode="cover" />}
          <MarkupSvg shapes={draft ? [...shapes, draft] : shapes} aspect={aspect} width={width} />
        </View>

        <View style={{ padding: 12, gap: 10 }}>
          <Text style={{ color: "#cbd5e1", textAlign: "center" }}>{hint}</Text>
          <View style={[s.row, { justifyContent: "center" }]}>
            <Chip label="➚ Arrow" active={tool === "arrow"} onPress={() => setTool("arrow")} />
            <Chip label="◯ Circle" active={tool === "ellipse"} onPress={() => setTool("ellipse")} />
            <Chip label="T Label" active={tool === "text"} onPress={() => setTool("text")} />
          </View>
          <View style={[s.row, { justifyContent: "center", gap: 14 }]}>
            {MARKUP_COLORS.map((c) => (
              <Pressable key={c} onPress={() => setColor(c)} accessibilityLabel={`Color ${c}`} accessibilityState={{ selected: color === c }}
                style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: color === c ? 3 : 1, borderColor: color === c ? "#fff" : "#475569" }} />
            ))}
          </View>
          <View style={[s.row, { justifyContent: "center" }]}>
            <Chip label="↶ Undo" onPress={() => setShapes((all) => all.slice(0, -1))} />
            <Chip label="Clear" onPress={() => setShapes([])} />
          </View>
          <Field label="Caption (optional)" value={caption} onChangeText={setCaption} placeholder="e.g. Rear foundation wall, left of the window" />
          <Button title={saving ? "Saving…" : "Save"} disabled={saving} onPress={async () => { setSaving(true); await save(shapes, aspect, caption); }} />
        </View>
      </ScrollView>

      <Modal visible={!!textAt} transparent animationType="fade" onRequestClose={() => setTextAt(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "center", backgroundColor: "rgba(0,0,0,.5)", padding: 24 }}>
          <View style={{ backgroundColor: "#fff", borderRadius: 12, padding: 16, gap: 12 }}>
            <Text style={[s.text, { fontWeight: "600" }]}>Label</Text>
            <TextInput autoFocus value={label} onChangeText={setLabel} maxLength={80} placeholder="e.g. Missing GFCI"
              style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, fontSize: 16 }} />
            <View style={s.row}>
              <View style={{ flex: 1 }}><Button title="Cancel" variant="secondary" onPress={() => setTextAt(null)} /></View>
              <View style={{ flex: 1 }}><Button title="Add" onPress={() => {
                if (textAt && label.trim()) setShapes((all) => [...all, { t: "text" as const, x: textAt.x, y: textAt.y, text: label.trim(), c: color }].slice(0, 50));
                setTextAt(null);
              }} /></View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
