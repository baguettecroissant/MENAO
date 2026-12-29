import {
  AGENDA_LABEL_MAX_LENGTH,
  DAY_PARTS,
  absenceOn,
  parisDateTime,
  type DayPart,
} from "@menao/core";
import { X } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FicheButton, PillTabs } from "@/components/pro/fiche-kit";
import { ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence, AgendaEntry } from "@/lib/pro-agenda";
import { Chip, Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font } = theme;
const t = fr.proAgenda.board.daysOff;

/** Jours choisis dans le mois (F-469) : les bloquer, en entier ou à moitié, ou les libérer. */
export function DaysOffBar({
  days,
  absences,
  items,
  busy,
  onBlock,
  onFree,
  onClose,
}: {
  days: readonly string[];
  absences: readonly AgendaAbsence[];
  items: readonly AgendaEntry[];
  busy: boolean;
  onBlock: (part: DayPart, label: string) => void;
  onFree: () => void;
  onClose: () => void;
}) {
  const [part, setPart] = useState<DayPart>("journee");
  const [label, setLabel] = useState("");
  const [other, setOther] = useState(false);
  const free = days.filter((d) => !absenceOn(absences, d));
  const planned = items.filter((i) => free.includes(parisDateTime(new Date(i.start)).date)).length;
  return (
    <View role="region" aria-label={t.title} style={styles.bar}>
      <View style={styles.head}>
        <View aria-live="polite" style={styles.flex}>
          <Text style={styles.title}>{days.length > 0 ? t.picked(days.length) : t.pickHint}</Text>
          {days.length === 1 ? <Text style={styles.text}>{t.addMore}</Text> : null}
          {planned > 0 ? <Text style={styles.text}>{t.planned(planned)}</Text> : null}
        </View>
        <Tappable role="button" aria-label={t.stop} onPress={onClose} style={styles.close}>
          <X size={20} color={colors.foreground} />
        </Tappable>
      </View>
      {free.length > 0 ? (
        <>
          <PillTabs
            label={t.partLabel}
            options={DAY_PARTS.map((p) => ({ value: p, label: t.parts[p] }))}
            value={part}
            onChange={setPart}
          />
          <View role="group" aria-label={t.label} style={styles.chips}>
            {t.suggestions.map((s) => (
              <Chip
                key={s}
                label={s}
                selected={!other && label === s}
                onPress={() => {
                  setLabel(!other && label === s ? "" : s);
                  setOther(false);
                }}
              />
            ))}
            <Chip
              label={t.other}
              selected={other}
              onPress={() => {
                setLabel("");
                setOther(!other);
              }}
            />
          </View>
          {other ? (
            <ToolField
              label={t.otherLabel}
              autoFocus
              value={label}
              onChangeText={setLabel}
              maxLength={AGENDA_LABEL_MAX_LENGTH}
            />
          ) : null}
          <FicheButton tall label={t.block} loading={busy} onPress={() => onBlock(part, label)} />
        </>
      ) : null}
      {days.length > free.length ? (
        <FicheButton
          tall
          label={t.free}
          variant={free.length > 0 ? "secondary" : "primary"}
          loading={busy}
          onPress={onFree}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    gap: 14,
    marginTop: 4,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: { flexDirection: "row", gap: 8 },
  flex: { flex: 1, gap: 2 },
  title: { fontFamily: font.bold, fontSize: 18, color: colors.foreground },
  text: { fontFamily: font.regular, fontSize: 15, color: colors["muted-foreground"] },
  close: {
    width: 44,
    height: 44,
    marginTop: -10,
    marginRight: -10,
    alignItems: "center",
    justifyContent: "center",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
