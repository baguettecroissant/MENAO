import { frenchSpacing, INSTRUCTION_NOTE_MAX, parisToday, type TeamInstruction } from "@menao/core";
import { Check, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { formatDayMonthAbbr } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { checkInstruction, removeInstruction } from "@/lib/team-day";
import { inOrder } from "@/lib/team-view";
import { theme } from "@/ui/theme";

const t = fr.proLive.team;
const { colors, font, spacing } = theme;

const shortDay = (day: string) => formatDayMonthAbbr(`${day}T12:00:00Z`);

/**
 * Consignes à cocher (F-487, ADR 0648), comme sur le site. Cocher se voit tout de suite ; un mot se
 * laisse ensuite, s'il y a quelque chose à signaler.
 */
export function InstructionList({
  items,
  who,
  onRemove = false,
  big = false,
  day,
  onChanged,
}: {
  items: readonly TeamInstruction[];
  /** Prénom devant chaque consigne, sur la fiche d'un chantier. */
  who?: (item: TeamInstruction) => string | null;
  /** L'encadrement peut retirer une consigne pas encore faite. */
  onRemove?: boolean;
  /** Sur l'accueil de celui qui les fait : de grandes cases, faciles avec des gants. */
  big?: boolean;
  /** Jour déjà dit par le titre (« Demain ») : il n'est pas répété. */
  day?: string;
  /** Relit la liste. */
  onChanged: () => Promise<unknown>;
}) {
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  /** Mot à laisser sur cette consigne ; l'ordre des lignes, gardé le temps de l'écrire. */
  const [noting, setNoting] = useState<{ id: string; order: string[] } | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const today = parisToday();
  const shown = noting ? inOrder(items, noting.order) : items;

  async function act(work: () => Promise<boolean>) {
    setFailed(false);
    const ok = await work().catch(() => false);
    if (!ok) {
      setFailed(true);
      haptic.error();
    }
    await onChanged();
    return ok;
  }

  async function tick(item: TeamInstruction, done: boolean) {
    // Déjà en route : un second toucher ne la croise pas.
    if (ticked[item.id] !== undefined) return;
    if (done) haptic.success();
    else haptic.select();
    setTicked((x) => ({ ...x, [item.id]: done }));
    if (done && big) {
      setNoting({ id: item.id, order: shown.map((i) => i.id) });
      setNote("");
    }
    await act(() => checkInstruction(item.id, done));
    setTicked((x) => Object.fromEntries(Object.entries(x).filter(([id]) => id !== item.id)));
  }

  async function sendNote(id: string) {
    const said = note.trim();
    if (!said) return setNoting(null);
    if (sending) return;
    setSending(true);
    const ok = await act(() => checkInstruction(id, true, said));
    setSending(false);
    if (!ok) return;
    haptic.success();
    // Une autre a pu être cochée pendant l'envoi : son mot reste ouvert.
    setNoting((current) => (current?.id === id ? null : current));
  }

  return (
    <View>
      {shown.map((item, index) => {
        const done = ticked[item.id] ?? item.doneAt !== null;
        const late = !done && item.dueOn < today;
        const name = who?.(item);
        const about = [
          late && t.late(shortDay(item.dueOn)),
          !late && !done && item.dueOn > today && item.dueOn !== day && shortDay(item.dueOn),
          big && item.chantier,
          big && item.from && t.from(item.from),
        ]
          .filter(Boolean)
          .join(" · ");
        const said = item.note ? `«\u00a0${item.note}\u00a0»` : null;
        return (
          <View key={item.id} style={index > 0 && styles.separator}>
            <View style={styles.line}>
              <Pressable
                role="checkbox"
                aria-checked={done}
                aria-label={[name ? `${name} : ${item.text}` : item.text, about, said]
                  .filter(Boolean)
                  .join(", ")}
                onPress={() => void tick(item, !done)}
                style={({ pressed }) => [
                  styles.check,
                  big && styles.checkBig,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.box, big && styles.boxBig, done && styles.boxDone]}>
                  {done ? (
                    <Check size={big ? 21 : 16} color={colors.surface} strokeWidth={3} />
                  ) : null}
                </View>
                <View style={[styles.texts, big && styles.textsBig]}>
                  <Text style={[styles.text, big && styles.textBig, done && styles.textDone]}>
                    {name ? <Text style={styles.name}>{`${name}\u00a0: `}</Text> : null}
                    {frenchSpacing(item.text)}
                  </Text>
                  {about ? <Text style={[styles.about, late && styles.late]}>{about}</Text> : null}
                  {said ? (
                    <View style={styles.note}>
                      <Text style={styles.noteText}>{said}</Text>
                    </View>
                  ) : null}
                </View>
              </Pressable>
              {onRemove && !done ? (
                <Pressable
                  role="button"
                  aria-label={t.remove(item.text)}
                  onPress={() => {
                    haptic.select();
                    void act(() => removeInstruction(item.id));
                  }}
                  style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
                >
                  <Trash2 size={18} color={colors["subtle-foreground"]} />
                </Pressable>
              ) : null}
            </View>
            {noting?.id === item.id && done && !item.note ? (
              <View style={styles.form}>
                <ToolField
                  label={t.noteLabel}
                  labelHidden
                  placeholder={t.notePlaceholder}
                  maxLength={INSTRUCTION_NOTE_MAX}
                  value={note}
                  onChangeText={setNote}
                  returnKeyType="send"
                  onSubmitEditing={() => void sendNote(item.id)}
                  style={styles.field}
                />
                <FicheButton
                  label={note.trim() ? t.noteSend : t.noteSkip}
                  variant="secondary"
                  tall
                  loading={sending}
                  onPress={() => void sendNote(item.id)}
                />
              </View>
            ) : null}
          </View>
        );
      })}
      {failed ? (
        <Text role="alert" style={styles.failed}>
          {t.failed}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  line: { flexDirection: "row", alignItems: "flex-start", gap: spacing(1) },
  check: {
    flex: 1,
    minWidth: 0,
    minHeight: theme.touchTarget,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    paddingVertical: 10,
  },
  checkBig: { minHeight: 60, gap: 14, paddingVertical: 14 },
  pressed: { opacity: 0.6 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  boxBig: { width: 34, height: 34, borderRadius: 10 },
  boxDone: { borderColor: colors.success, backgroundColor: colors.success },
  texts: { flex: 1, minWidth: 0, gap: 1, paddingTop: 2 },
  textsBig: { paddingTop: 5 },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
  textBig: { fontFamily: font.semibold, fontSize: 17, lineHeight: 23 },
  textDone: { color: colors["muted-foreground"], textDecorationLine: "line-through" },
  name: { fontFamily: font.semibold },
  about: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  late: { fontFamily: font.semibold, color: colors.warning },
  note: {
    alignSelf: "flex-start",
    marginTop: spacing(1),
    paddingHorizontal: spacing(3),
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  noteText: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.foreground },
  remove: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  form: { flexDirection: "row", alignItems: "center", gap: spacing(2), paddingBottom: 14 },
  field: { flex: 1 },
  failed: {
    paddingVertical: spacing(2),
    fontFamily: font.semibold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.danger,
  },
});
