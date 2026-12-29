import { AGENDA_LABEL_MAX_LENGTH, daysBetween } from "@menao/core";
import { X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { FicheButton, FicheTag } from "@/components/pro/fiche-kit";
import { DateField, ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { formatDayMonth, formatDayMonthShort } from "@/lib/format";
import type { AgendaAbsence } from "@/lib/pro-agenda";
import { addAbsence, deleteAbsence, type AbsenceErrors } from "@/lib/pro-availability";
import { Chip, Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proAvailability.absences;
const { colors, font, spacing } = theme;

type Outcome = { success: string } | { error: string };

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** « Du 13 au 20 février · 8 jours », la prochaine absence ; les suivantes sont comptées. */
export function nextAbsence(absences: AgendaAbsence[]): string {
  const first = absences[0];
  if (!first) return t.empty;
  const [from, to] = [formatDayMonth(first.startsOn), formatDayMonth(first.endsOn)];
  // Même mois : dit une fois.
  const sameMonth = first.startsOn.slice(0, 7) === first.endsOn.slice(0, 7);
  return [
    capitalize(t.period(sameMonth && from !== to ? (from.split(/\s/)[0] ?? from) : from, to)),
    " · ",
    t.days(daysBetween(first.startsOn, first.endsOn) + 1),
    absences.length > 1 ? t.more(absences.length - 1) : "",
  ].join("");
}

/**
 * Congés et absences (F-44), comme sur le site : pendant une absence, l'artisan n'est plus proposé
 * dans les recherches. Absences en cours et à venir, ajout avec motifs fréquents, à l'intérieur de
 * la ligne « Congés et absences » (F-455).
 */
export function AbsencesManager({
  absences,
  today,
  onChanged,
}: {
  absences: AgendaAbsence[];
  today: string;
  onChanged: () => void;
}) {
  const [removing, setRemoving] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function remove(id: string) {
    setRemoving(id);
    const result = await deleteAbsence(id);
    setRemoving(null);
    if ("success" in result) {
      toast.success(result.success);
      setOutcome(null);
      onChanged();
    } else setOutcome(result);
  }

  return (
    <>
      {absences.length > 0 ? (
        <View style={styles.list}>
          {absences.map((a) => {
            const period = t.period(formatDayMonthShort(a.startsOn), formatDayMonthShort(a.endsOn));
            return (
              <View key={a.id} style={styles.item}>
                <View style={styles.itemText}>
                  <Text style={styles.itemTitle}>{capitalize(period)}</Text>
                  <Text style={styles.small}>
                    {[t.days(daysBetween(a.startsOn, a.endsOn) + 1), a.label]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                  {a.startsOn <= today ? <FicheTag text={t.ongoing} tone="warning" dot /> : null}
                </View>
                <Pressable
                  role="button"
                  aria-label={t.remove(period)}
                  aria-disabled={removing === a.id}
                  disabled={removing === a.id}
                  hitSlop={8}
                  onPress={() => void remove(a.id)}
                  style={styles.iconButton}
                >
                  {removing === a.id ? (
                    <ActivityIndicator size="small" color={colors["muted-foreground"]} />
                  ) : (
                    <X size={18} color={colors["muted-foreground"]} />
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
      {outcome && "error" in outcome ? <Notice tone="error">{outcome.error}</Notice> : null}
      <AddAbsenceForm
        today={today}
        onAdded={() => {
          setOutcome(null);
          onChanged();
        }}
      />
      <Text style={styles.text}>{t.text}</Text>
    </>
  );
}

function AddAbsenceForm({ today, onAdded }: { today: string; onAdded: () => void }) {
  // Le calendrier montre toujours un jour : le même que celui qui sera enregistré.
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState(today);
  const [label, setLabel] = useState("");
  const [errors, setErrors] = useState<AbsenceErrors>({});
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    setPending(true);
    const result = await addAbsence({
      startsOn,
      endsOn,
      label,
    });
    setPending(false);
    if ("fields" in result) {
      setErrors(result.fields);
      setOutcome(null);
      return;
    }
    setErrors({});
    setOutcome("success" in result ? null : result);
    if ("success" in result) {
      toast.success(result.success);
      setStartsOn(today);
      setEndsOn(today);
      setLabel("");
      onAdded();
    }
  }

  return (
    <View style={styles.form}>
      <View style={styles.dates}>
        <DateField
          label={t.from}
          date={startsOn}
          minDate={today}
          onDate={(value) => {
            setStartsOn(value);
            // Le dernier jour ne peut pas précéder le premier : il le suit par défaut.
            if (endsOn < value) setEndsOn(value);
            setErrors({});
          }}
          error={errors.startsOn}
          style={styles.date}
        />
        <DateField
          label={t.to}
          date={endsOn}
          minDate={startsOn}
          onDate={(value) => {
            setEndsOn(value);
            setErrors({});
          }}
          error={errors.endsOn}
          style={styles.date}
        />
      </View>
      <ToolField
        label={t.label}
        value={label}
        onChangeText={setLabel}
        maxLength={AGENDA_LABEL_MAX_LENGTH}
        error={errors.label}
      />
      <View aria-label={t.suggestionsLabel} style={styles.chips}>
        {t.suggestions.map((s) => (
          <Chip key={s} label={s} selected={label === s} onPress={() => setLabel(s)} />
        ))}
      </View>
      {outcome && "error" in outcome ? <Notice tone="error">{outcome.error}</Notice> : null}
      {outcome && "success" in outcome ? <Notice tone="success">{outcome.success}</Notice> : null}
      <FicheButton label={t.add} onPress={() => void submit()} loading={pending} />
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  list: { gap: spacing(2) },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(2),
    paddingLeft: spacing(3.5),
    paddingRight: spacing(1),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  itemText: { flex: 1, gap: 3, alignItems: "flex-start" },
  itemTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  small: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  iconButton: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  form: { gap: spacing(3) },
  dates: { flexDirection: "row", gap: spacing(2.5) },
  date: { flex: 1, minWidth: 0 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
});
