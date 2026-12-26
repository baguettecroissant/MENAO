import {
  type Catalogue,
  type CataloguePart,
  catalogueParts,
  formatCoefficient,
  formatEurosInput,
  formatQuantity,
  formatRateBp,
  type LibrarySettings,
  type OwnSupplyPrices,
  parseEuros,
  type PricedCatalogueWork,
  vatCents,
} from "@menao/core";
import { ChevronRight, RotateCcw } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { FicheButton, FicheLink } from "@/components/pro/fiche-kit";
import { ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { formatCents, formatVatRate } from "@/lib/format";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;
const t = fr.proLibrary.catalogue;
const ts = t.sheet;
const units = fr.proQuote.unitsShort as Record<string, string>;

/**
 * Fiche d'un ouvrage de la bibliothèque MENAO (F-378), comme sur le site : son prix, comment il est
 * fait, et chaque fourniture avec son prix public. Toucher une fourniture donne son propre prix
 * d'achat ; le temps et la composition se changent sur ordinateur, en adaptant l'ouvrage.
 */
export function MenaoWorkSheet({
  work,
  catalogue,
  settings,
  own,
  adapted,
  onPrice,
  onClose,
  locked = false,
}: {
  /** Ouvrage ouvert ; rien : feuille fermée. */
  work: PricedCatalogueWork | null;
  catalogue: Catalogue | null;
  settings: LibrarySettings;
  own: OwnSupplyPrices;
  /** Il a déjà sa version de cet ouvrage. */
  adapted: boolean;
  /** Enregistre un prix d'achat (null : retour au prix public) ; faux si rien n'a été gardé. */
  onPrice: (code: string, priceCents: number | null) => Promise<boolean>;
  onClose: () => void;
  /** Mode exemples : tout se regarde, rien ne s'enregistre. */
  locked?: boolean;
}) {
  /** Fourniture dont le prix se change, à la place de la fiche. */
  const [changing, setChanging] = useState<string | null>(null);
  const parts = work && catalogue ? catalogueParts(catalogue, work.code, settings, own) : [];
  const part = parts.find((p) => p.code === changing) ?? null;
  const back = () => setChanging(null);
  const close = () => {
    back();
    onClose();
  };
  return (
    <BottomSheet
      visible={work !== null}
      onClose={part ? back : close}
      title={part?.designation ?? work?.designation ?? ""}
      closeLabel={part ? ts.back : t.close}
    >
      {part ? (
        <SupplyPrice key={part.code} part={part} onPrice={onPrice} onDone={back} />
      ) : work ? (
        <Work
          work={work}
          parts={parts}
          settings={settings}
          adapted={adapted}
          onChange={locked ? null : setChanging}
        />
      ) : null}
    </BottomSheet>
  );
}

const hours = (milli: number) => (milli / 1000).toLocaleString("fr-FR");
const unitOf = (unit: string) => units[unit] ?? unit;

function Work({
  work,
  parts,
  settings,
  adapted,
  onChange,
}: {
  work: PricedCatalogueWork;
  parts: CataloguePart[];
  settings: LibrarySettings;
  adapted: boolean;
  onChange: ((code: string) => void) | null;
}) {
  const { pricing } = work;
  const price = pricing.priceCents;
  const labor = pricing.labor.saleCents;
  const rate = formatVatRate(work.vatRateBp);
  // Le milieu de la fourchette s'arrondit une seule fois : les deux parts font bien le total.
  const supplies = price !== null && labor !== null ? price - labor : pricing.supplies.saleCents;
  const range =
    pricing.range && pricing.range.lowCents !== pricing.range.highCents ? pricing.range : null;
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View>
        <Text style={styles.price}>
          {price === null ? "—" : formatCents(price)}
          <Text style={styles.per}>{`  ${ts.per(unitOf(work.unit))}`}</Text>
        </Text>
        <Text style={styles.muted}>
          {price === null
            ? t.rates.missing
            : work.vatRateBp > 0
              ? ts.ttc(formatCents(price + vatCents(price, work.vatRateBp)), rate)
              : ts.vat(rate)}
        </Text>
      </View>

      <Block title={ts.how}>
        {work.hoursMilli > 0 ? (
          <Row
            label={ts.labor}
            detail={ts.laborDetail(
              hours(work.hoursMilli),
              settings.hourPriceCents === null ? "—" : formatCents(settings.hourPriceCents),
            )}
            value={labor === null ? "—" : formatCents(labor)}
          />
        ) : null}
        {parts.length > 0 ? (
          <Row
            label={ts.supplies}
            detail={ts.suppliesDetail(formatCoefficient(settings.supplyCoefBp))}
            value={supplies === null ? "—" : formatCents(supplies)}
          />
        ) : null}
        {pricing.marginCents !== null && pricing.markupBp !== null ? (
          <Row
            label={ts.margin}
            value={`${formatCents(pricing.marginCents)} · ${formatRateBp(pricing.markupBp)}`}
            tone={pricing.marginCents < 0 ? "danger" : "success"}
          />
        ) : null}
        {range ? (
          <Text style={styles.small}>
            {ts.range(formatCents(range.lowCents), formatCents(range.highCents))}
          </Text>
        ) : null}
      </Block>

      <Block title={ts.list}>
        <Text style={styles.small}>{parts.length > 0 ? ts.listLead : ts.noSupplies}</Text>
        {parts.map((part) => (
          <Pressable
            key={part.code}
            role="button"
            aria-label={ts.change(part.designation)}
            disabled={!onChange}
            onPress={() => onChange?.(part.code)}
            style={({ pressed }) => [styles.supply, pressed && styles.pressed]}
          >
            <View style={styles.grow}>
              <Text style={styles.supplyName}>{part.designation}</Text>
              <Text style={styles.small}>
                {`${formatQuantity(part.quantityMilli)} ${unitOf(part.unit)}`}
                {part.saleCents === null ? "" : ` · ${formatCents(part.saleCents)}`}
              </Text>
            </View>
            <View style={styles.side}>
              <Text style={styles.value}>
                {part.unitPriceCents === null ? "—" : formatCents(part.unitPriceCents)}
              </Text>
              <Text style={[styles.small, part.own && styles.own]}>
                {part.own ? ts.own : ts.public}
              </Text>
            </View>
            {onChange ? <ChevronRight size={18} color={colors["muted-foreground"]} /> : null}
          </Pressable>
        ))}
      </Block>

      {work.description ? (
        <Block title={ts.description}>
          <Text style={styles.text}>{work.description}</Text>
        </Block>
      ) : null}
      {work.reference ? (
        <Text style={styles.muted}>{`${ts.reference} : ${work.reference}`}</Text>
      ) : null}
      <Text style={styles.muted}>{adapted ? ts.openHint : ts.adaptHint}</Text>
    </ScrollView>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View role="group" aria-label={title} style={styles.block}>
      <Text role="heading" style={styles.heading}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row({
  label,
  detail,
  value,
  tone,
}: {
  label: string;
  detail?: string;
  value: string;
  tone?: "success" | "danger";
}) {
  return (
    <View style={styles.row}>
      <View style={styles.grow}>
        <Text style={styles.text}>{label}</Text>
        {detail ? <Text style={styles.small}>{detail}</Text> : null}
      </View>
      <Text style={[styles.value, tone && { color: colors[tone] }]}>{value}</Text>
    </View>
  );
}

/** Son prix d'achat pour une fourniture : il compte dans tous les ouvrages qui s'en servent. */
function SupplyPrice({
  part,
  onPrice,
  onDone,
}: {
  part: CataloguePart;
  onPrice: (code: string, priceCents: number | null) => Promise<boolean>;
  onDone: () => void;
}) {
  const known = part.unitPriceCents === null ? "" : formatEurosInput(part.unitPriceCents);
  const [value, setValue] = useState(part.own ? known : "");
  const [error, setError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  async function save(priceCents: number | null) {
    setError(undefined);
    setSaving(true);
    const saved = await onPrice(part.code, priceCents);
    setSaving(false);
    if (saved) onDone();
    else setError(ts.priceError);
  }

  function submit() {
    const priceCents = parseEuros(value);
    if (priceCents === null || priceCents < 1) return setError(ts.priceInvalid);
    void save(priceCents);
  }

  return (
    <>
      <ToolField
        label={ts.price(unitOf(part.unit))}
        value={value}
        onChangeText={(next) => {
          setValue(next);
          setError(undefined);
        }}
        placeholder={known}
        keyboardType="decimal-pad"
        selectTextOnFocus
        autoFocus
        error={error}
        hint={ts.listLead}
      />
      <FicheButton
        label={ts.save}
        tall
        loading={saving}
        disabled={!value.trim()}
        onPress={submit}
      />
      {part.own && !saving ? (
        <FicheLink icon={RotateCcw} label={ts.reset} onPress={() => void save(null)} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: spacing(5), paddingBottom: spacing(1) },
  price: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 40,
    color: colors.foreground,
  },
  per: { fontFamily: font.regular, fontSize: 15, color: colors["muted-foreground"] },
  muted: {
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
  own: { fontFamily: font.semibold, color: colors["primary-strong"] },
  block: { gap: spacing(1) },
  heading: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 48,
    paddingVertical: spacing(1.5),
  },
  grow: { flex: 1, minWidth: 0 },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  value: {
    fontFamily: font.semibold,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  supply: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    minHeight: 56,
    paddingVertical: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pressed: { opacity: 0.7 },
  supplyName: { fontFamily: font.regular, fontSize: 15, lineHeight: 20, color: colors.foreground },
  side: { alignItems: "flex-end" },
});
