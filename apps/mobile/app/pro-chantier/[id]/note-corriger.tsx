import {
  formatQuantity,
  NOTE_LIMITS,
  type NotePost,
  parseQuantity,
  QUOTE_UNITS,
} from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { Plus, Trash2 } from "lucide-react-native";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ActionScreen, ActionSubmit } from "@/components/pro/action-kit";
import { FicheCard, FicheLink } from "@/components/pro/fiche-kit";
import { FieldPair, SelectField, ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { readScreenCache, writeScreenCache } from "@/lib/screen-cache";
import { askTechnicalNote, technicalNoteKey, type TechnicalNoteView } from "@/lib/technical-note";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;
const t = fr.proNote;
const units: Record<string, string> = fr.proQuote.unitsShort;
const plain = (milli: number) => formatQuantity(milli).replace(/\s/g, "");
const lines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/**
 * Correction de la note technique (F-470) : un poste, ou le mot pour l'équipe (`mot`). Ce que
 * l'artisan corrige n'est plus jamais réécrit ensuite.
 */
export default function CorrectNoteScreen() {
  const { id, poste } = useLocalSearchParams<{ id: string; poste?: string; mot?: string }>();
  // La note vient d'être lue par l'écran d'avant ; une relecture n'efface pas la saisie.
  const [view] = useState(() => readScreenCache<TechnicalNoteView | null>(technicalNoteKey(id)));
  const post = view?.note?.posts.find((p) => p.key === poste);
  if (poste && !post) {
    return (
      <ActionScreen bar={t.title} title={t.correct}>
        <Notice tone="error">{t.failed}</Notice>
      </ActionScreen>
    );
  }
  return post ? (
    <PostForm id={id} post={post} />
  ) : (
    <FreeForm id={id} text={view?.note?.free ?? ""} />
  );
}

function useSave(id: string) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(request: Parameters<typeof askTechnicalNote>[1]) {
    setError(null);
    setSaving(true);
    const next = await askTechnicalNote(id, request);
    setSaving(false);
    if (next?.status !== "prete") return setError(t.saveFailed);
    writeScreenCache(technicalNoteKey(id), next);
    router.back();
  }
  return { saving, error, setError, save };
}

function FreeForm({ id, text }: { id: string; text: string }) {
  const [draft, setDraft] = useState(text);
  const { saving, error, save } = useSave(id);
  return (
    <ActionScreen
      bar={t.title}
      title={t.freeLabel}
      footer={
        <ActionSubmit
          label={t.save}
          loading={saving}
          onPress={() => void save({ action: "corriger", mot: draft })}
        />
      }
    >
      <ToolField
        label={t.freeLabel}
        labelHidden
        value={draft}
        onChangeText={setDraft}
        placeholder={t.freeHint}
        maxLength={3000}
        multiline
        autoFocus
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
    </ActionScreen>
  );
}

type Row = {
  id: number;
  key: string | null;
  name: string;
  quantity: string;
  unit: string;
  supplier: string;
};

function PostForm({ id, post }: { id: string; post: NotePost }) {
  const [hours, setHours] = useState(plain(post.hoursMilli));
  const [people, setPeople] = useState(String(post.people));
  const [steps, setSteps] = useState(post.steps.join("\n"));
  const [tools, setTools] = useState(post.tools.join("\n"));
  const [watch, setWatch] = useState(post.watch.join("\n"));
  const [drying, setDrying] = useState(post.drying ?? "");
  const [rows, setRows] = useState<Row[]>(() =>
    post.materials.map((m, at) => ({
      id: at,
      key: m.key,
      name: m.name,
      quantity: plain(m.quantityMilli),
      unit: m.unit,
      supplier: m.supplier ?? "",
    })),
  );
  const nextId = useRef(post.materials.length);
  const { saving, error, setError, save } = useSave(id);
  const change = (row: number, patch: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.id === row ? { ...r, ...patch } : r)));

  function submit() {
    const hoursMilli = hours.trim() === "0" ? 0 : parseQuantity(hours);
    const crew = Number(people);
    if (hoursMilli === null) return setError(t.form.badHours);
    if (!Number.isInteger(crew) || crew < 1 || crew > NOTE_LIMITS.people) {
      return setError(t.form.badPeople(NOTE_LIMITS.people));
    }
    const materials = [];
    for (const row of rows) {
      if (!row.name.trim()) continue;
      const quantityMilli = parseQuantity(row.quantity);
      if (quantityMilli === null) return setError(t.form.badQuantity(row.name));
      materials.push({
        key: row.key,
        name: row.name.trim(),
        quantityMilli,
        unit: row.unit,
        supplier: row.supplier.trim() || null,
      });
    }
    void save({
      action: "corriger",
      poste: post.key,
      change: {
        hoursMilli,
        people: crew,
        steps: lines(steps),
        tools: lines(tools),
        watch: lines(watch),
        drying: drying.trim() || null,
        materials,
      },
    });
  }

  return (
    <ActionScreen
      bar={t.title}
      title={t.correct}
      lead={post.title}
      footer={
        <>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <ActionSubmit label={t.save} loading={saving} onPress={submit} />
        </>
      }
    >
      <FieldPair>
        <ToolField
          label={t.form.hours}
          value={hours}
          onChangeText={setHours}
          keyboardType="decimal-pad"
          style={styles.half}
        />
        <ToolField
          label={t.form.people}
          value={people}
          onChangeText={setPeople}
          keyboardType="number-pad"
          style={styles.half}
        />
      </FieldPair>
      <Text role="heading" style={styles.heading}>
        {t.materials}
      </Text>
      {rows.map((row) => (
        <FicheCard key={row.id} padding={4} gap={3}>
          <View style={styles.name}>
            <ToolField
              label={t.form.name}
              value={row.name}
              onChangeText={(name) => change(row.id, { name })}
              maxLength={160}
              style={styles.half}
            />
            <Pressable
              role="button"
              aria-label={t.form.remove(row.name)}
              onPress={() => setRows((all) => all.filter((r) => r.id !== row.id))}
              style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
            >
              <Trash2 size={19} color={colors["muted-foreground"]} />
            </Pressable>
          </View>
          <FieldPair>
            <ToolField
              label={t.form.quantity}
              value={row.quantity}
              onChangeText={(quantity) => change(row.id, { quantity })}
              keyboardType="decimal-pad"
              style={styles.half}
            />
            <SelectField
              label={t.form.unit}
              value={row.unit}
              options={[...new Set<string>([row.unit, ...QUOTE_UNITS])].map((unit) => ({
                value: unit,
                label: units[unit] ?? unit,
              }))}
              onChange={(unit) => change(row.id, { unit })}
              style={styles.half}
            />
          </FieldPair>
          <ToolField
            label={t.form.supplier}
            value={row.supplier}
            onChangeText={(supplier) => change(row.id, { supplier })}
            maxLength={120}
          />
        </FicheCard>
      ))}
      {rows.length < NOTE_LIMITS.materials ? (
        <FicheLink
          icon={Plus}
          label={t.form.add}
          onPress={() =>
            setRows((all) => [
              ...all,
              { id: nextId.current++, key: null, name: "", quantity: "1", unit: "u", supplier: "" },
            ])
          }
        />
      ) : null}
      <ToolField
        label={t.form.steps}
        hint={t.form.perLine}
        value={steps}
        onChangeText={setSteps}
        multiline
      />
      <ToolField
        label={t.toolsOf}
        hint={t.form.perLine}
        value={tools}
        onChangeText={setTools}
        multiline
      />
      <ToolField
        label={t.watch}
        hint={t.form.perLine}
        value={watch}
        onChangeText={setWatch}
        multiline
      />
      <ToolField
        label={t.form.drying}
        value={drying}
        onChangeText={setDrying}
        maxLength={NOTE_LIMITS.textLength}
      />
    </ActionScreen>
  );
}

const styles = StyleSheet.create({
  half: { flex: 1, minWidth: 0 },
  heading: { fontFamily: font.display, fontSize: 20, lineHeight: 25, color: colors.foreground },
  name: { flexDirection: "row", alignItems: "flex-end", gap: spacing(1) },
  remove: { width: 44, height: 48, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
});
