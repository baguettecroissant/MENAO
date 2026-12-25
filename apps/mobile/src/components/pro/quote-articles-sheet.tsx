import { articlePicks, lineTotalHtCents, parseQuantity } from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { Check, Plus } from "lucide-react-native";
import { useMemo, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
  useWindowDimensions,
} from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { ListSearch } from "@/components/list-kit";
import { FicheButton } from "@/components/pro/fiche-kit";
import { QuantityKeys, QuantityStepper } from "@/components/pro/quote-quantity";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { AppWork } from "@/lib/library";
import { theme } from "@/ui/theme";
import type { PrivateCost } from "./quote-line-sheet";

const t = fr.proQuote;
const ta = t.articles;
const { colors, font, radius, spacing } = theme;
const units = t.unitsShort as Record<string, string>;

/** Article choisi, prêt à entrer au devis : une ligne, ou celles d'un ouvrage détaillé. */
export type PickedLine = { line: QuoteLineInput; cost: PrivateCost };

type Article = {
  key: string;
  designation: string;
  /** « Votre bibliothèque » ou « Dans 4 de vos devis ». */
  source: string;
  priceCents: number;
  unit: string;
  lines: PickedLine[];
};

/** Ouvrages et lignes d'anciens devis sous une même forme, les plus utilisés d'abord. */
function articlesOf(
  works: readonly AppWork[],
  past: readonly { sentOn: string; lines: readonly QuoteLineInput[] }[],
  query: string,
): Article[] {
  return articlePicks({ works, past, query }).map((pick): Article => {
    if (pick.kind === "past") {
      const { line } = pick;
      return {
        key: `d-${line.designation}|${line.unitLabel || line.unit}`,
        designation: line.designation,
        source: ta.inQuotes(pick.count),
        priceCents: line.unitPriceHtCents,
        unit: line.unitLabel || (units[line.unit] ?? line.unit),
        lines: [{ line, cost: { unitCostCents: null, workId: null } }],
      };
    }
    const { work } = pick;
    return {
      key: `o-${work.id}`,
      designation: work.designation,
      source: pick.count > 0 ? ta.inQuotes(pick.count) : t.library.heading,
      priceCents: work.pricing.priceCents ?? 0,
      unit: units[work.unit] ?? work.unit,
      lines: work.lines.map((l) => ({
        line: {
          type: l.type,
          designation: l.designation,
          description: l.description,
          quantityMilli: 1000,
          unit: l.unit as QuoteLineInput["unit"],
          unitPriceHtCents: l.unitPriceHtCents,
          vatRateBp: l.vatRateBp,
        },
        cost: { unitCostCents: l.unitCostCents, workId: l.workId },
      })),
    };
  });
}

/**
 * « Mes articles » (F-377) : une vraie liste où piocher, les articles les plus utilisés en haut,
 * puis le reste de la bibliothèque. On en choisit plusieurs, chacun avec sa quantité, et ils
 * entrent au devis d'un coup.
 */
export function QuoteArticlesSheet({
  visible,
  onClose,
  works,
  past,
  onAdd,
  submitLabel = ta.submit,
}: {
  visible: boolean;
  onClose: () => void;
  works: readonly AppWork[];
  past: readonly { sentOn: string; lines: readonly QuoteLineInput[] }[];
  onAdd: (lines: PickedLine[]) => void;
  /** « Ajouter 3 articles au devis », ou à la facture. */
  submitLabel?: (count: number) => string;
}) {
  const picking = useRef(false);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onBackdrop={() => {
        if (!picking.current) onClose();
      }}
      title={t.quick.articles}
      closeLabel={t.cancelLine}
    >
      <Articles
        works={works}
        past={past}
        onAdd={onAdd}
        submitLabel={submitLabel}
        onPicking={(value) => {
          picking.current = value;
        }}
      />
    </BottomSheet>
  );
}

function Articles({
  works,
  past,
  onAdd,
  submitLabel,
  onPicking,
}: {
  works: readonly AppWork[];
  past: readonly { sentOn: string; lines: readonly QuoteLineInput[] }[];
  onAdd: (lines: PickedLine[]) => void;
  submitLabel: (count: number) => string;
  /** Articles déjà choisis : la feuille ne se ferme plus en touchant à côté. */
  onPicking: (picking: boolean) => void;
}) {
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState("");
  /** Articles choisis, dans l'ordre où ils l'ont été, avec la quantité tapée. */
  const [picked, setPicked] = useState<{ article: Article; quantity: string }[]>([]);
  const [calculating, setCalculating] = useState<string | null>(null);
  const quantityRef = useRef<TextInputInstance>(null);
  const articles = useMemo(() => articlesOf(works, past, query), [works, past, query]);
  const wrong = picked.some((p) => (parseQuantity(p.quantity) ?? 0) <= 0);

  function update(next: { article: Article; quantity: string }[]) {
    onPicking(next.length > 0);
    setPicked(next);
  }

  function toggle(article: Article) {
    haptic.select();
    update(
      picked.some((p) => p.article.key === article.key)
        ? picked.filter((p) => p.article.key !== article.key)
        : [...picked, { article, quantity: "1" }],
    );
  }

  function submit() {
    onPicking(false);
    onAdd(
      picked.flatMap(({ article, quantity }) =>
        article.lines.map((l) => ({
          ...l,
          line: { ...l.line, quantityMilli: parseQuantity(quantity) ?? 1000 },
        })),
      ),
    );
  }

  return (
    <>
      <ListSearch value={query} onChangeText={setQuery} placeholder={ta.search} />
      <FlatList
        data={articles}
        keyExtractor={(article) => article.key}
        // Hauteur fixe : la feuille ne saute pas sous le doigt pendant la recherche.
        style={[styles.list, { height: Math.round(height * 0.56) }]}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        extraData={[picked, calculating]}
        ItemSeparatorComponent={Separator}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {works.length === 0 && past.every((q) => q.lines.length === 0) ? ta.empty : t.noResult}
          </Text>
        }
        renderItem={({ item }) => {
          const choice = picked.find((p) => p.article.key === item.key);
          const milli = choice ? parseQuantity(choice.quantity) : null;
          const setQuantity = (quantity: string) =>
            update(picked.map((p) => (p.article.key === item.key ? { ...p, quantity } : p)));
          return (
            <View style={styles.item}>
              <Pressable
                role="checkbox"
                aria-checked={choice !== undefined}
                aria-label={(choice ? ta.remove : ta.add)(item.designation)}
                onPress={() => toggle(item)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.grow}>
                  <Text style={styles.designation}>{item.designation}</Text>
                  <Text style={styles.source}>
                    <Text style={styles.price}>{formatCents(item.priceCents)}</Text>
                    {` ${t.ht} / ${item.unit} · ${item.source}`}
                  </Text>
                </View>
                <View style={[styles.add, choice && styles.addOn]}>
                  {choice ? (
                    <Check size={18} color={colors["primary-foreground"]} strokeWidth={2.6} />
                  ) : (
                    <Plus size={18} color={colors["primary-strong"]} strokeWidth={2.4} />
                  )}
                </View>
              </Pressable>
              {choice ? (
                <View style={styles.quantity}>
                  <View style={styles.stepper}>
                    <QuantityStepper
                      label={ta.quantity(item.designation)}
                      value={choice.quantity}
                      inputRef={calculating === item.key ? quantityRef : undefined}
                      invalid={milli === null}
                      onChange={setQuantity}
                      onFocus={() => setCalculating(item.key)}
                      onBlur={() => setCalculating(null)}
                    />
                  </View>
                  <Text style={styles.unit}>{item.unit}</Text>
                  <Text style={styles.total}>
                    {milli === null ? "" : formatCents(lineTotalHtCents(milli, item.priceCents))}
                  </Text>
                </View>
              ) : null}
              {choice && calculating === item.key ? (
                <QuantityKeys
                  value={choice.quantity}
                  unit={item.unit}
                  inputRef={quantityRef}
                  onChange={setQuantity}
                />
              ) : null}
            </View>
          );
        }}
      />
      <FicheButton
        label={submitLabel(picked.length)}
        tall
        disabled={picked.length === 0 || wrong}
        onPress={submit}
      />
    </>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1, marginHorizontal: -spacing(5) },
  listContent: { paddingHorizontal: spacing(5) },
  separator: { height: 1, backgroundColor: colors.border },
  empty: {
    paddingVertical: spacing(6),
    textAlign: "center",
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  item: { paddingVertical: spacing(2.5), gap: spacing(2) },
  row: { flexDirection: "row", alignItems: "center", gap: spacing(3), minHeight: 48 },
  pressed: { opacity: 0.7 },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  designation: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.foreground,
  },
  source: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  price: { fontFamily: font.semibold, color: colors.label },
  add: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors["primary-soft"],
  },
  addOn: { backgroundColor: colors.primary },
  quantity: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  stepper: { width: 176 },
  unit: { fontFamily: font.medium, fontSize: 15, color: colors.label },
  total: {
    flex: 1,
    textAlign: "right",
    fontFamily: font.semibold,
    fontSize: 16,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
});
