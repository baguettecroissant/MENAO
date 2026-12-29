import {
  QUOTE_OWN_NOTE_MAX_LENGTH,
  QUOTE_SECTION_MAX_LENGTH,
  type QuoteRetention,
  RETENTION_DEFAULT_PERCENT,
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
import { EyeOff, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { FicheButton, FicheLink, FicheRow } from "@/components/pro/fiche-kit";
import { Fold, FoldLine, FoldRow } from "@/components/pro/fold";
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

/** Ce qui se règle pour tout le devis : chacun a sa feuille. */
export type QuoteSetting = "discount" | "note" | "retention";

/** Valeur d'un réglage en une ligne (« 5 % », « Caution bancaire ») ; null : pas au devis. */
export function quoteSettingValue(setting: QuoteSetting, terms: QuoteTerms): string | null {
  if (setting === "note") return terms.note?.trim() || null;
  if (setting === "discount") {
    return terms.discountPercentBp
      ? `${formatPercentBp(terms.discountPercentBp)} %`
      : terms.discountAmountCents
        ? formatCents(terms.discountAmountCents)
        : null;
  }
  const retention = terms.retention ?? null;
  if (retention === null) return null;
  return retention.mode === "caution"
    ? te.retention.cautionShort
    : te.retention.on(retention.percent);
}

/**
 * Feuilles des réglages du devis (F-377) : la remise, la note et la retenue de garantie. La plupart
 * des devis n'en ont aucune : elles s'ajoutent depuis « Partie, option, remise, note… », puis
 * tiennent chacune en une ligne sous le devis (F-455).
 */
export function QuoteSettingSheets({
  open,
  onClose,
  terms,
  onTerms,
  totalTtcCents,
  totalsWith,
}: {
  open: QuoteSetting | null;
  onClose: () => void;
  terms: QuoteTerms;
  onTerms: (terms: QuoteTerms) => void;
  totalTtcCents: number;
  /** Totaux du devis avec une remise à l'essai (calcul de @menao/core). */
  totalsWith: (discount: Discount) => Totals;
}) {
  const apply = (patch: Partial<QuoteTerms>) => {
    onTerms({ ...terms, ...patch });
    onClose();
  };
  return (
    <>
      <BottomSheet
        visible={open === "discount"}
        onClose={onClose}
        title={te.discount}
        closeLabel={t.cancelLine}
      >
        <DiscountForm terms={terms} totalsWith={totalsWith} onApply={apply} />
      </BottomSheet>
      <BottomSheet
        visible={open === "note"}
        onClose={onClose}
        title={te.note}
        closeLabel={t.cancelLine}
      >
        <NoteForm note={terms.note} onApply={(note) => apply({ note })} />
      </BottomSheet>
      <BottomSheet
        visible={open === "retention"}
        onClose={onClose}
        title={te.retention.title}
        closeLabel={t.cancelLine}
      >
        <RetentionForm
          // On vient de la demander : proposée à son taux habituel, « Annuler » n'en garde rien.
          value={terms.retention ?? { mode: "retenue", percent: RETENTION_DEFAULT_PERCENT }}
          totalTtcCents={totalTtcCents}
          onApply={(next) => apply({ retention: next })}
        />
      </BottomSheet>
    </>
  );
}

/** « Ajouter une partie » : son nom, puis sa première ligne. */
export function QuoteSectionSheet({
  visible,
  onClose,
  onCreate,
}: {
  visible: boolean;
  onClose: () => void;
  onCreate: (name: string) => void;
}) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t.add.addSection}
      closeLabel={t.cancelLine}
    >
      <SectionForm onCreate={onCreate} />
    </BottomSheet>
  );
}

function SectionForm({ onCreate }: { onCreate: (name: string) => void }) {
  const [name, setName] = useState("");
  const create = () => {
    if (name.trim()) onCreate(name.trim());
  };
  return (
    <>
      <ToolField
        label={te.sectionName}
        placeholder={te.sectionPlaceholder}
        hint={te.sectionHint}
        value={name}
        onChangeText={setName}
        maxLength={QUOTE_SECTION_MAX_LENGTH}
        returnKeyType="next"
        onSubmitEditing={create}
        autoFocus
      />
      <FicheButton label={t.add.createSection} tall disabled={!name.trim()} onPress={create} />
    </>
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
        labelHidden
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

/** Haut de la jauge de marge : 40 %, ou plus si la marge ou le seuil dépassent. */
const GAUGE_MAX_BP = 4000;

/**
 * « Votre marge » (ADR 0294), pour l'artisan seul, en une ligne comme sur le site (F-455) : le
 * montant et le taux, ou combien de coûts il manque. Ouverte, la jauge avec son seuil. « Ajouter
 * leur coût » ouvre d'un coup toutes les lignes qui n'en ont pas.
 */
export function QuoteMargin({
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
  const { marginCents, markupBp } = margin;
  return (
    <>
      {marginCents === null || markupBp === null ? (
        missing.length > 0 ? (
          <FoldRow
            icon={EyeOff}
            title={t.library.marginTitle}
            detail={t.library.missingCost(missing.length)}
            onPress={() => setOpen(true)}
          />
        ) : (
          <FoldLine icon={EyeOff} title={t.library.marginTitle} detail={t.library.none} />
        )
      ) : (
        <KnownMargin
          marginCents={marginCents}
          markupBp={markupBp}
          alertBp={alertBp}
          counted={margin.counted}
          lines={margin.lines}
          missing={missing.length}
          onAddCosts={() => setOpen(true)}
        />
      )}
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
    </>
  );
}

function KnownMargin({
  marginCents,
  markupBp,
  alertBp,
  counted,
  lines,
  missing,
  onAddCosts,
}: {
  marginCents: number;
  markupBp: number;
  alertBp: number | null;
  counted: number;
  lines: number;
  missing: number;
  onAddCosts: () => void;
}) {
  const below = belowMarginAlert(markupBp, alertBp);
  const loss = markupBp < 0;
  const top = Math.max(GAUGE_MAX_BP, alertBp ?? 0, markupBp);
  const at = (bp: number) => `${Math.min(100, Math.max(0, (bp / top) * 100))}%` as const;
  return (
    <Fold
      icon={EyeOff}
      title={t.library.marginTitle}
      detail={`${formatCents(marginCents)} · ${formatRateBp(markupBp)}`}
      alert={
        [
          loss
            ? t.library.loss
            : below && alertBp !== null
              ? t.library.belowShort(formatRateBp(alertBp))
              : null,
          missing > 0 ? t.library.withoutCostShort(missing) : null,
        ]
          .filter(Boolean)
          .join(" · ") || null
      }
      alertTone={loss ? "danger" : "warning"}
    >
      <View style={styles.gaugeBox}>
        <View
          role="meter"
          aria-label={t.library.gaugeLabel(formatRateBp(top))}
          aria-valuemin={0}
          aria-valuemax={top / 100}
          aria-valuenow={Math.max(0, markupBp) / 100}
          style={styles.gauge}
        >
          <View
            style={[
              styles.gaugeBar,
              { width: at(markupBp) },
              below && { backgroundColor: colors.warning },
            ]}
          />
          {alertBp !== null ? <View style={[styles.gaugeMark, { left: at(alertBp) }]} /> : null}
        </View>
        <View style={styles.gaugeScale}>
          <Text style={styles.small}>{"0\u00a0%"}</Text>
          {alertBp !== null ? (
            <Text style={styles.small}>{t.library.gaugeThreshold(formatRateBp(alertBp))}</Text>
          ) : null}
          <Text style={styles.small}>{formatRateBp(top)}</Text>
        </View>
      </View>
      <Text style={styles.text}>
        {t.library.counted(counted, lines)}
        {missing > 0 ? (
          <>
            {` ${t.library.withoutCost(missing)} `}
            <Text role="button" style={styles.link} onPress={onAddCosts}>
              {t.library.addCost}
            </Text>
          </>
        ) : null}
      </Text>
      {below && alertBp !== null ? (
        <Notice tone="info">
          {t.library.below(formatRateBp(markupBp), formatRateBp(alertBp))}
        </Notice>
      ) : null}
      <Text style={styles.text}>{t.library.privacy}</Text>
    </Fold>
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
  pressed: { backgroundColor: colors["primary-softer"] },
  settingLabel: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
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
  gaugeBox: { gap: spacing(1.5) },
  gauge: { height: 10, borderRadius: 5, backgroundColor: colors.border },
  gaugeBar: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 5,
    backgroundColor: colors.success,
  },
  gaugeMark: {
    position: "absolute",
    top: -4,
    bottom: -4,
    width: 2,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: colors.ink,
  },
  gaugeScale: { flexDirection: "row", justifyContent: "space-between" },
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
