import {
  availableFromChoices,
  type AvailabilityStatus,
  type AvailableFromChoice,
} from "@menao/core";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { DateField, ToolSwitch } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { formatDayMonth, formatDayMonthShort } from "@/lib/format";
import { setAvailableFrom, setPaused } from "@/lib/pro-availability";
import { Chip, Notice, Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proAvailability;
const { colors, font, spacing } = theme;

/**
 * Recevoir ou non de nouvelles demandes (F-44 ; F-455), comme sur le site : un interrupteur, et la
 * date des prochains chantiers possibles, à changer d'un toucher.
 */
export function StatusCard({
  status,
  paused,
  availableFrom,
  today,
  onChanged,
}: {
  status: AvailabilityStatus;
  paused: boolean;
  availableFrom: string | null;
  today: string;
  onChanged: () => Promise<void>;
}) {
  // Le geste se voit tout de suite, sans attendre la réponse.
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const on = wanted ?? !paused;
  const saved = availableFrom && availableFrom > today ? availableFrom : null;

  async function toggle(next: boolean) {
    setWanted(next);
    setError(null);
    const result = await setPaused(!next);
    if ("error" in result) setError(result.error);
    else {
      toast.success(result.success);
      await onChanged();
    }
    setWanted(null);
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.texts}>
          <Text role="heading" style={styles.title}>
            {status.kind === "pause"
              ? t.status.pause.title
              : status.kind === "conges"
                ? t.status.conges.title(formatDayMonth(status.until))
                : t.status.title}
          </Text>
          {status.kind === "pause" || status.kind === "conges" ? (
            <Text style={styles.text}>{t.status[status.kind].text}</Text>
          ) : (
            <Text style={styles.text}>
              {t.from.lead}{" "}
              <Text style={styles.when}>
                {saved ? t.from.since(formatDayMonth(saved)) : t.from.nowShort}
              </Text>
            </Text>
          )}
        </View>
        <ToolSwitch
          label={t.status.toggle}
          value={on}
          disabled={wanted !== null}
          tone="primary"
          onChange={(next) => void toggle(next)}
        />
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Tappable
        role="button"
        aria-expanded={choosing}
        hitSlop={8}
        onPress={() => setChoosing((v) => !v)}
        style={styles.change}
      >
        <Text style={styles.changeText}>{t.from.change}</Text>
      </Tappable>
      {choosing ? (
        <AvailableFrom
          saved={saved}
          today={today}
          onSaved={async () => {
            await onChanged();
            setChoosing(false);
          }}
        />
      ) : null}
    </View>
  );
}

/** Date des prochains chantiers possibles : quatre choix, ou une autre date. */
function AvailableFrom({
  saved,
  today,
  onSaved,
}: {
  saved: string | null;
  today: string;
  onSaved: () => Promise<void>;
}) {
  const choices = availableFromChoices(today);
  const matching = choices.find((c) => c.date === saved)?.key ?? null;
  const [other, setOther] = useState(saved !== null && matching === null);
  const [otherDate, setOtherDate] = useState(saved ?? today);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = (key: AvailableFromChoice, date: string | null) =>
    date ? t.from.choiceLabel(t.from.choices[key], formatDayMonthShort(date)) : t.from.choices[key];

  async function save(value: string) {
    if (pending) return;
    setPending(true);
    setError(null);
    const result = await setAvailableFrom(value);
    if ("error" in result) setError(result.error);
    else {
      toast.success(result.success);
      await onSaved();
    }
    setPending(false);
  }

  return (
    <View style={styles.from}>
      <View style={styles.fromHead}>
        <Text role="heading" style={styles.fromTitle}>
          {t.from.title}
        </Text>
        <Text style={styles.text}>{t.from.text}</Text>
      </View>
      <View style={styles.chips}>
        {choices.map(({ key, date }) => (
          <Chip
            key={key}
            label={label(key, date)}
            selected={!other && matching === key}
            onPress={() => {
              setOther(false);
              void save(date ?? "");
            }}
          />
        ))}
        <Chip label={t.from.other} selected={other} onPress={() => setOther(!other)} />
      </View>
      {other ? (
        <>
          <DateField
            label={t.from.otherLabel}
            date={otherDate}
            minDate={today}
            onDate={setOtherDate}
          />
          <FicheButton label={t.from.save} onPress={() => void save(otherDate)} loading={pending} />
        </>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing(1.5),
    padding: spacing(4),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  head: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  title: {
    fontFamily: font.display,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  text: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: -0.15,
    color: colors["muted-foreground"],
  },
  when: { fontFamily: font.semibold, color: colors.foreground },
  change: { alignSelf: "flex-start", minHeight: 32, justifyContent: "center" },
  changeText: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  from: {
    gap: spacing(3),
    marginTop: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(4),
  },
  fromHead: { gap: 3 },
  fromTitle: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
});
