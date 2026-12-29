import {
  formatCoefficient,
  formatEurosInput,
  type MenaoTrade,
  parseCoefficient,
  parseEuros,
} from "@menao/core";
import { BookOpen, Check, FileText, type LucideIcon, Plus, Upload } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { startLibrary } from "@/lib/library";
import { Button, Notice, Screen, TextField } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;
const t = fr.proLibrary.start;
/** Repère MENAO de la cloison BA13 : 0,35 h de pose au m² (exemple du lot 41). */
const EXAMPLE_HOURS_MILLI = 350;

/**
 * Premier passage dans la bibliothèque (F-147, lot 41 ; F-455, ADR 0617), une question à la fois,
 * comme sur le site : d'où viennent les ouvrages (bibliothèque MENAO pour ses métiers, import sur
 * ordinateur, devis), puis les deux réglages qui donnent les prix.
 */
export function MenaoLibraryStart({
  trades,
  devisCount,
  hourPriceCents,
  coefBp,
  onDone,
  header,
}: {
  /** En-tête de l'onglet Argent ; le bouton « Créer » reste en bas d'écran (maquette). */
  header?: ReactNode;
  trades: MenaoTrade[];
  devisCount: number;
  hourPriceCents: number | null;
  coefBp: number;
  onDone: (added: number) => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [others, setOthers] = useState(false);
  const [choice, setChoice] = useState<"menao" | "devis">("menao");
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(trades.filter((tr) => tr.mine).map((tr) => tr.code)),
  );
  const [hourPrice, setHourPrice] = useState(
    hourPriceCents === null ? "" : formatEurosInput(hourPriceCents),
  );
  const [coef, setCoef] = useState(formatCoefficient(coefBp));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const count = trades.filter((tr) => picked.has(tr.code)).reduce((s, tr) => s + tr.works, 0);
  // Ses métiers d'abord ; les autres d'un toucher (et ceux déjà cochés restent visibles).
  const mine = trades.filter((tr) => tr.mine || picked.has(tr.code));
  const shown = others || mine.length === 0 ? trades : mine;
  const ready = choice !== "menao" || picked.size > 0;
  const hourCents = parseEuros(hourPrice);
  const coefBasis = parseCoefficient(coef.replace(/^×\s*/, ""));
  const toggle = (code: string) =>
    setPicked((set) => {
      const next = new Set(set);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  const goTo = (next: 1 | 2) => {
    setError(null);
    setStep(next);
  };

  async function create() {
    const hour = hourPrice.trim() ? parseEuros(hourPrice) : null;
    const coefValue = coef.trim() ? parseCoefficient(coef.replace(/^×\s*/, "")) : 10_000;
    if ((hourPrice.trim() && hour === null) || coefValue === null) return setError(t.invalid);
    if (choice === "menao" && hour === null) return setError(t.hourRequired);
    if (choice === "menao" && picked.size === 0) return setError(t.noTrade);
    setError(null);
    setBusy(true);
    const result = await startLibrary({
      choice,
      trades: [...picked],
      hourPriceCents: hour,
      coefBp: coefValue,
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone(result.added);
  }

  return (
    <Screen
      page={String(step)}
      footer={
        step === 1 ? (
          <Button label={t.next} disabled={!ready} onPress={() => goTo(2)} />
        ) : (
          <View style={styles.actions}>
            <View style={styles.back}>
              <Button label={t.back} variant="secondary" onPress={() => goTo(1)} />
            </View>
            <View style={styles.create}>
              <Button label={t.create} onPress={create} loading={busy} disabled={!ready} />
            </View>
          </View>
        )
      }
    >
      {header}
      <View style={styles.wrap}>
        <View style={styles.head}>
          <Text style={styles.step}>{t.stepOf(step)}</Text>
          <Text style={styles.title} role="heading">
            {step === 1 ? t.startTitle : t.settingsTitle}
          </Text>
          <Text style={styles.lead}>{step === 1 ? t.startLead : t.settingsLead}</Text>
        </View>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {step === 1 ? (
          <View role="radiogroup" aria-label={t.choiceLabel} style={styles.wrap}>
            <Option
              icon={BookOpen}
              title={t.menaoTitle}
              text={t.menaoText}
              selected={choice === "menao"}
              onPress={() => setChoice("menao")}
            >
              <View role="group" aria-label={t.tradesLabel} style={styles.trades}>
                <View style={styles.chips}>
                  {shown.map((tr) => (
                    <TradeChip
                      key={tr.code}
                      label={tr.label}
                      count={tr.works}
                      picked={picked.has(tr.code)}
                      onPress={() => toggle(tr.code)}
                    />
                  ))}
                  {shown.length < trades.length ? (
                    <Pressable
                      role="button"
                      onPress={() => setOthers(true)}
                      style={({ pressed }) => [
                        styles.chip,
                        styles.chipOthers,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Plus size={16} color={colors.label} />
                      <Text style={[styles.chipLabel, { color: colors.label }]}>
                        {fr.proLibrary.catalogue.others}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                <Text style={styles.optionText}>{t.tradesHint(count)}</Text>
              </View>
            </Option>
            <Option
              icon={FileText}
              title={t.devisTitle}
              text={t.devisText(devisCount)}
              selected={choice === "devis"}
              onPress={() => setChoice("devis")}
            />
            <Option
              icon={Upload}
              title={t.importTitle}
              text={t.importText}
              selected={false}
              disabled
            />
          </View>
        ) : (
          <>
            <TextField
              label={t.hourPrice}
              value={hourPrice}
              onChangeText={setHourPrice}
              keyboardType="decimal-pad"
              placeholder="55,00"
            />
            <TextField
              label={t.coef}
              value={coef}
              onChangeText={setCoef}
              keyboardType="decimal-pad"
            />
            <View style={styles.example}>
              <Text style={styles.exampleTitle}>{t.exampleTitle}</Text>
              <View style={styles.exampleRow}>
                <Text style={[styles.optionText, styles.exampleLabel]}>
                  {t.examplePose(hourCents === null ? "—" : formatCents(hourCents))}
                </Text>
                <Text style={styles.exampleValue}>
                  {hourCents === null
                    ? "—"
                    : formatCents(Math.round((hourCents * EXAMPLE_HOURS_MILLI) / 1000))}
                </Text>
              </View>
              <View style={styles.exampleRow}>
                <Text style={[styles.optionText, styles.exampleLabel]}>
                  {t.exampleSupplies(coefBasis === null ? "—" : formatCoefficient(coefBasis))}
                </Text>
                <Text style={styles.exampleValue}>{t.exampleSuppliesValue}</Text>
              </View>
              <Text style={[styles.optionText, styles.exampleNote]}>{t.settingsNote}</Text>
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

/** Un métier et son nombre d'ouvrages : coché, il est dans la bibliothèque. */
function TradeChip({
  label,
  count,
  picked,
  onPress,
}: {
  label: string;
  count: number;
  picked: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="checkbox"
      aria-checked={picked}
      aria-label={`${label}, ${count}`}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, picked && styles.chipPicked, pressed && styles.pressed]}
    >
      {picked ? <Check size={16} color={colors["primary-strong"]} strokeWidth={3} /> : null}
      <Text style={[styles.chipLabel, styles.chipText]}>
        {label} <Text style={styles.chipCount}>{count}</Text>
      </Text>
    </Pressable>
  );
}

function Option({
  icon: Icon,
  title,
  text,
  selected,
  onPress,
  disabled = false,
  children,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  selected: boolean;
  onPress?: () => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.option, selected && styles.optionSelected, disabled && styles.disabled]}>
      <Pressable
        role="radio"
        aria-checked={selected}
        aria-disabled={disabled}
        aria-label={title}
        disabled={disabled}
        onPress={onPress}
        style={styles.optionRow}
      >
        <View style={styles.optionIcon}>
          <Icon size={20} color={colors.ink} />
        </View>
        <View style={styles.optionTexts}>
          <Text style={styles.optionTitle}>{title}</Text>
          <Text style={styles.optionText}>{text}</Text>
        </View>
        {disabled ? null : (
          <View style={[styles.radio, selected && styles.radioOn]}>
            {selected ? <View style={styles.radioDot} /> : null}
          </View>
        )}
      </Pressable>
      {selected && children ? <View style={styles.optionExtra}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing(4) },
  head: { gap: spacing(1) },
  step: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
  title: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  actions: { flexDirection: "row", gap: spacing(2.5) },
  back: { flex: 1 },
  create: { flex: 2 },
  option: {
    gap: spacing(3.5),
    padding: spacing(4),
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionSelected: { borderWidth: 2, borderColor: colors.ink, padding: spacing(4) - 1 },
  disabled: { opacity: 0.6 },
  optionRow: { flexDirection: "row", gap: spacing(3.5), alignItems: "center" },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  optionTexts: { flex: 1, gap: 2 },
  optionTitle: { fontFamily: font.bold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  optionText: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  optionExtra: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing(3.5) },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors["border-strong"],
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.ink },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.ink },
  trades: { gap: spacing(3) },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  chip: {
    maxWidth: "100%",
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(3.5),
  },
  chipPicked: { borderColor: colors.ink, backgroundColor: colors["primary-softer"] },
  chipOthers: { borderStyle: "dashed", borderColor: colors["border-strong"] },
  chipLabel: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  chipText: { flexShrink: 1 },
  chipCount: { fontFamily: font.medium, color: colors["muted-foreground"] },
  pressed: { opacity: 0.7 },
  example: {
    gap: spacing(2),
    padding: spacing(4),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  exampleTitle: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  exampleRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing(3) },
  exampleLabel: { flex: 1 },
  exampleValue: { fontFamily: font.bold, fontSize: 14, lineHeight: 20, color: colors.foreground },
  exampleNote: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing(2.5) },
});
