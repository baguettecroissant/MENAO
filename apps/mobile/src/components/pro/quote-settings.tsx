import {
  QUOTE_OWN_NOTE_MAX_LENGTH,
  type QuoteRetention,
  belowMarginAlert,
  formatPercentBp,
  formatRateBp,
  lineTotalHtCents,
  markupRateBp,
  parseEuros,
  parsePercentBp,
  type quoteMargin,
  type quoteTotals,
} from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { ChevronRight, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { FicheButton, FicheCard, FicheLink, FicheRow } from "@/components/pro/fiche-kit";
import { quantityText } from "@/components/pro/quote-line-card";
import { AmountInput } from "@/components/pro/quote-quantity";
import { QuoteRetentionFields } from "@/components/pro/quote-retention";
import { ToolField } from "@/components/pro/tools-kit";
import { Segmented } from "@/components/segmented";
import { fr } from "@/i18n/fr";
import { formatCents, formatVatRate } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { QuoteTerms } from "@/lib/pro-quotes";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuote;
const te = t.elite;
const tv = t.quoteVat;
const { colors, font, spacing } = theme;
const priceInput = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, useGrouping: false });

type Totals = ReturnType<typeof quoteTotals>;
type Discount = { percentBp?: number; amountCents?: number };

/**
 * Réglages du devis (F-377) : la remise, la note et la retenue de garantie tiennent chacune sur une
 * rangée avec leur valeur ; un toucher ouvre leur feuille. La plupart des devis n'en ont aucune :
 * elles ne prennent plus la moitié de l'écran.
 */
export function QuoteSettings({
  terms,
  onTerms,
  totalTtcCents,
  totalsWith,
}: {
  terms: QuoteTerms;
  onTerms: (terms: QuoteTerms) => void;
  totalTtcCents: number;
  /** Totaux du devis avec une remise à l'essai (calcul de @menao/core). */
  totalsWith: (discount: Discount) => Totals;
}) {
  const [open, setOpen] = useState<"discount" | "note" | "retention" | null>(null);
  const close = () => setOpen(null);
  const apply = (patch: Partial<QuoteTerms>) => {
    onTerms({ ...terms, ...patch });
    close();
  };
  const retention = terms.retention ?? null;
  return (
    <FicheCard padding={0} gap={0}>
      <SettingRow
        label={te.discount}
        value={
          terms.discountPercentBp
            ? `${formatPercentBp(terms.discountPercentBp)} %`
            : terms.discountAmountCents
              ? formatCents(terms.discountAmountCents)
              : null
        }
        onPress={() => setOpen("discount")}
      />
      <SettingRow
        label={te.note}
        value={terms.note?.trim() || null}
        onPress={() => setOpen("note")}
        separated
      />
      <SettingRow
        label={te.retention.title}
        value={
          retention === null
            ? null
            : retention.mode === "caution"
              ? te.retention.cautionShort
              : te.retention.on(retention.percent)
        }
        onPress={() => setOpen("retention")}
        separated
      />

      <BottomSheet
        visible={open === "discount"}
        onClose={close}
        title={te.discount}
        closeLabel={t.cancelLine}
      >
        <DiscountForm terms={terms} totalsWith={totalsWith} onApply={apply} />
      </BottomSheet>
      <BottomSheet
        visible={open === "note"}
        onClose={close}
        title={te.note}
        closeLabel={t.cancelLine}
      >
        <NoteForm note={terms.note} onApply={(note) => apply({ note })} />
      </BottomSheet>
      <BottomSheet
        visible={open === "retention"}
        onClose={close}
        title={te.retention.title}
        closeLabel={t.cancelLine}
      >
        <RetentionForm
          value={retention}
          totalTtcCents={totalTtcCents}
          onApply={(next) => apply({ retention: next })}
        />
      </BottomSheet>
    </FicheCard>
  );
}

function SettingRow({
  label,
  value,
  onPress,
  separated = false,
}: {
  label: string;
  value: string | null;
  onPress: () => void;
  separated?: boolean;
}) {
  return (
    <Pressable
      role="button"
      aria-label={`${label} : ${value ?? te.none}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.setting,
        separated && styles.separated,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.settingLabel}>{label}</Text>
      <Text style={[styles.settingValue, value ? styles.settingOn : null]} numberOfLines={1}>
        {value ?? te.none}
      </Text>
      <ChevronRight size={18} color={colors["border-strong"]} />
    </Pressable>
  );
}

function DiscountForm({
  terms,
  totalsWith,
  onApply,
}: {
  terms: QuoteTerms;
  totalsWith: (discount: Discount) => Totals;
  onApply: (patch: Partial<QuoteTerms>) => void;
}) {
  const [mode, setMode] = useState<"percent" | "amount">(
    terms.discountAmountCents ? "amount" : "percent",
  );
  const [input, setInput] = useState(() =>
    terms.discountAmountCents
      ? priceInput(terms.discountAmountCents)
      : terms.discountPercentBp
        ? formatPercentBp(terms.discountPercentBp)
        : "",
  );
  const value = input.trim() ? (mode === "percent" ? parsePercentBp : parseEuros)(input) : null;
  const invalid = input.trim() !== "" && (value === null || value <= 0);
  const discount = value && value > 0 ? value : null;
  const totals = discount
    ? totalsWith(mode === "percent" ? { percentBp: discount } : { amountCents: discount })
    : null;
  return (
    <>
      <Segmented
        label={te.discount}
        options={[
          { value: "percent" as const, label: te.discountPercent },
          { value: "amount" as const, label: te.discountAmount },
        ]}
        value={mode}
        onChange={setMode}
      />
      <AmountInput
        label={te.discount}
        value={input}
        onChange={setInput}
        invalid={invalid}
        suffix={mode === "percent" ? "%" : "€"}
        placeholder={mode === "percent" ? "5" : "0,00"}
        autoFocus
      />
      {invalid ? <Text style={styles.error}>{te.discountInvalid}</Text> : null}
      {totals ? (
        <View>
          <FicheRow
            label={te.discountLine(mode === "percent" && value ? formatPercentBp(value) : null)}
            value={formatCents(-totals.discountHtCents)}
          />
          <FicheRow label={t.totalTtc} value={formatCents(totals.totalTtcCents)} />
        </View>
      ) : null}
      {terms.discountPercentBp || terms.discountAmountCents ? (
        <FicheLink
          icon={Trash2}
          label={te.discountRemove}
          tone="danger"
          onPress={() => onApply({ discountPercentBp: null, discountAmountCents: null })}
        />
      ) : null}
      <FicheButton
        label={tv.apply}
        tall
        disabled={invalid}
        onPress={() =>
          onApply({
            discountPercentBp: mode === "percent" ? discount : null,
            discountAmountCents: mode === "amount" ? discount : null,
          })
        }
      />
    </>
  );
}

function NoteForm({
  note,
  onApply,
}: {
  note: string | null;
  onApply: (note: string | null) => void;
}) {
  const [text, setText] = useState(note ?? "");
  return (
    <>
      <ToolField
        label={te.note}
        hint={te.noteHint}
        value={text}
        onChangeText={setText}
        maxLength={QUOTE_OWN_NOTE_MAX_LENGTH}
        multiline
        autoFocus
      />
      <FicheButton label={tv.apply} tall onPress={() => onApply(text.trim() || null)} />
    </>
  );
}

function RetentionForm({
  value,
  totalTtcCents,
  onApply,
}: {
  value: QuoteRetention;
  totalTtcCents: number;
  onApply: (value: QuoteRetention) => void;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <>
      <QuoteRetentionFields value={draft} totalTtcCents={totalTtcCents} onChange={setDraft} />
      <FicheButton label={tv.apply} tall onPress={() => onApply(draft)} />
    </>
  );
}

/** « TVA du devis » (F-236, lot 95) : « Changer le taux pour tout le devis ». */
export function QuoteVatSheet({
  visible,
  onClose,
  title = tv.title,
  rates,
  value,
  onApply,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  rates: readonly number[];
  value: number;
  onApply: (rate: number) => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} closeLabel={t.cancelLine}>
      <Text style={styles.text}>{tv.sheetText}</Text>
      <View role="radiogroup" aria-label={title}>
        {[...rates].reverse().map((rate) => {
          const option = tv.options[rate];
          const on = value === rate;
          return (
            <Pressable
              key={rate}
              role="radio"
              aria-checked={on}
              // Un toucher suffit : le taux s'applique et la feuille se ferme.
              onPress={() => {
                haptic.select();
                onApply(rate);
              }}
              style={({ pressed }) => [styles.vatOption, pressed && styles.pressed]}
            >
              <View style={[styles.radio, on && styles.radioOn]}>
                {on ? <View style={styles.radioDot} /> : null}
              </View>
              <View style={styles.grow}>
                <Text style={styles.settingLabel}>
                  {option ? `${formatVatRate(rate)} · ${option.title}` : formatVatRate(rate)}
                </Text>
                {option ? <Text style={styles.text}>{option.text}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

type CostLine = QuoteLineInput & { key: string };

/**
 * « Votre marge » (ADR 0294), pour l'artisan seul. Les lignes sans coût se disent en une phrase,
 * ici et nulle part ailleurs (F-377) ; « Ajouter leur coût » les ouvre toutes d'un coup.
 */
export function QuoteMarginCard({
  margin,
  alertBp,
  missing,
  onCosts,
}: {
  margin: ReturnType<typeof quoteMargin>;
  alertBp: number | null;
  /** Lignes du devis sans coût privé. */
  missing: readonly CostLine[];
  onCosts: (costs: Record<string, number>) => void;
}) {
  const [open, setOpen] = useState(false);
  const low = belowMarginAlert(margin.markupBp, alertBp);
  return (
    <FicheCard padding={4.5} gap={1.5}>
      <View style={styles.marginHead}>
        <Text style={styles.eyebrow}>{t.library.marginTitle}</Text>
        <Text style={styles.small}>{t.library.private}</Text>
      </View>
      {margin.marginCents === null || margin.markupBp === null ? (
        // Aucun coût connu : la phrase du bas dit tout.
        missing.length > 0 ? null : (
          <Text style={styles.small}>{t.library.none}</Text>
        )
      ) : (
        <>
          <View style={styles.marginValue}>
            <Text style={styles.marginAmount}>{formatCents(margin.marginCents)}</Text>
            <Text style={[styles.marginRate, (margin.markupBp < 0 || low) && styles.marginLow]}>
              {formatRateBp(margin.markupBp)}
            </Text>
          </View>
          {alertBp !== null ? (
            <Text style={styles.small}>{t.library.threshold(formatRateBp(alertBp))}</Text>
          ) : null}
          {low && alertBp !== null ? (
            <Notice tone="info">
              {t.library.below(formatRateBp(margin.markupBp), formatRateBp(alertBp))}
            </Notice>
          ) : null}
        </>
      )}
      {missing.length > 0 ? (
        <Text style={styles.text}>
          {`${t.library.withoutCost(missing.length)} `}
          <Text role="button" style={styles.link} onPress={() => setOpen(true)}>
            {t.library.addCost}
          </Text>
        </Text>
      ) : null}
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t.library.cost}
        closeLabel={t.cancelLine}
      >
        <CostsForm
          lines={missing}
          onApply={(costs) => {
            setOpen(false);
            onCosts(costs);
          }}
        />
      </BottomSheet>
    </FicheCard>
  );
}

/** Coût de chaque ligne qui n'en a pas : un champ par ligne, la marge qu'il donne en face. */
function CostsForm({
  lines,
  onApply,
}: {
  lines: readonly CostLine[];
  onApply: (costs: Record<string, number>) => void;
}) {
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const typed = lines.flatMap((line) => {
    const input = inputs[line.key]?.trim();
    return input ? [{ key: line.key, cents: parseEuros(input) }] : [];
  });
  const invalid = typed.some((c) => c.cents === null);
  return (
    <>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.costs}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {lines.map((line) => {
          const input = inputs[line.key] ?? "";
          const cents = input.trim() ? parseEuros(input) : null;
          const rate =
            cents === null || line.unitPriceHtCents === 0
              ? null
              : markupRateBp(lineTotalHtCents(1000, line.unitPriceHtCents), cents);
          return (
            <View key={line.key} style={styles.cost}>
              <View style={styles.grow}>
                <Text style={styles.settingLabel} numberOfLines={2}>
                  {line.designation}
                </Text>
                <Text style={styles.small}>
                  {t.lineAmount(quantityText(line), formatCents(line.unitPriceHtCents))}
                </Text>
                {rate === null ? null : (
                  <Text style={[styles.costRate, rate < 0 && styles.marginLow]}>
                    {rate < 0 ? t.library.loss : t.library.lineMargin(formatRateBp(rate))}
                  </Text>
                )}
              </View>
              <View style={styles.costInput}>
                <AmountInput
                  label={`${t.library.cost} : ${line.designation}`}
                  value={input}
                  invalid={input.trim() !== "" && cents === null}
                  onChange={(value) => setInputs({ ...inputs, [line.key]: value })}
                />
              </View>
            </View>
          );
        })}
      </ScrollView>
      <FicheButton
        label={tv.apply}
        tall
        disabled={typed.length === 0 || invalid}
        onPress={() => onApply(Object.fromEntries(typed.map((c) => [c.key, c.cents ?? 0])))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0, gap: 2 },
  setting: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 54,
    paddingLeft: spacing(4),
    paddingRight: spacing(3),
  },
  separated: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors["primary-softer"] },
  settingLabel: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
  settingValue: {
    flex: 1,
    minWidth: 0,
    textAlign: "right",
    fontFamily: font.regular,
    fontSize: 15,
    color: colors["muted-foreground"],
  },
  settingOn: { fontFamily: font.medium, color: colors.label },
  text: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  small: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  link: { fontFamily: font.semibold, color: colors["primary-strong"] },
  vatOption: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    paddingVertical: spacing(3.5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  radio: {
    width: 22,
    height: 22,
    marginTop: 1,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors["border-strong"],
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  eyebrow: {
    fontFamily: font.bold,
    fontSize: 13,
    letterSpacing: 0.5,
    color: colors["muted-foreground"],
  },
  marginHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  marginValue: { flexDirection: "row", alignItems: "baseline", gap: spacing(2) },
  marginAmount: {
    fontFamily: font.display,
    fontSize: 22,
    color: colors.foreground,
    fontVariant: ["tabular-nums"],
  },
  marginRate: { fontFamily: font.semibold, fontSize: 15, color: colors.success },
  marginLow: { color: colors.danger },
  scroll: { flexShrink: 1 },
  costs: { paddingBottom: spacing(1) },
  cost: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  costRate: { fontFamily: font.medium, fontSize: 13, color: colors.success },
  costInput: { width: 116 },
  error: { fontFamily: font.regular, fontSize: 13, color: colors.danger },
});
