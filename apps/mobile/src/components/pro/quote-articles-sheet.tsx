import {
  articlePicks,
  type CatalogueShelf,
  type CatalogueWork,
  catalogueQuoteLine,
  catalogueShelves,
  lineTotalHtCents,
  parseQuantity,
  searchWorks,
  shelfWorks,
} from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { Check, Plus } from "lucide-react-native";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import {
  FlatList,
  type FlatListInstance,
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
import { MenaoRatesCard } from "@/components/pro/menao-rates";
import { WidenSearch } from "@/components/pro/menao-widen";
import { QuantityKeys, QuantityStepper } from "@/components/pro/quote-quantity";
import { SelectField } from "@/components/pro/tools-kit";
import { Segmented } from "@/components/segmented";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { AppWork } from "@/lib/library";
import type { QuoteShelf } from "@/lib/menao-catalogue";
import { theme } from "@/ui/theme";
import type { PrivateCost } from "./quote-line-sheet";

const t = fr.proQuote;
const ta = t.articles;
const tc = fr.proLibrary.catalogue;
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

/** Réponses de la bibliothèque MENAO à une recherche. */
const MAX_FOUND = 80;
/** Place du choix de la famille : rendue à la liste quand il n'est pas là. */
const SHELF_ROOM = 60;

const shelfKey = (shelf: CatalogueShelf) => `${shelf.trade}|${shelf.family ?? ""}`;

/** Rayons de chaque métier suivi. */
const shelvesOf = (menao: QuoteShelf) =>
  menao.trades.flatMap(({ code, label, mine }) => {
    const catalogue = mine ? menao.catalogues.get(code) : undefined;
    if (!catalogue || catalogue.works.length === 0) return [];
    return catalogueShelves(catalogue, { essentials: tc.essentials, other: tc.noFamily }).map(
      (option) => ({ ...option, group: label }),
    );
  });

/** Ouvrages MENAO à ses prix, sous la même forme que ses articles ; aucun sans prix. */
function menaoArticles(menao: QuoteShelf, works: readonly CatalogueWork[]): Article[] {
  return works.flatMap((found): Article[] => {
    const work = menao.price(found);
    const line = work ? catalogueQuoteLine(work) : null;
    if (!work || !line) return [];
    return [
      {
        key: `m-${work.code}`,
        designation: work.designation,
        source: work.family ?? tc.noFamily,
        priceCents: line.unitPriceHtCents,
        unit: units[work.unit] ?? work.unit,
        lines: [
          {
            line: {
              type: line.type,
              designation: line.designation,
              description: line.description,
              quantityMilli: 1000,
              unit: line.unit as QuoteLineInput["unit"],
              unitPriceHtCents: line.unitPriceHtCents,
              vatRateBp: line.vatRateBp,
            },
            cost: { unitCostCents: line.unitCostCents, workId: null },
          },
        ],
      },
    ];
  });
}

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
  menao = null,
  onAdd,
  submitLabel = ta.submit,
}: {
  visible: boolean;
  onClose: () => void;
  works: readonly AppWork[];
  past: readonly { sentOn: string; lines: readonly QuoteLineInput[] }[];
  /** Bibliothèque MENAO (F-378) : un second rayon, à côté de ses articles. */
  menao?: QuoteShelf | null;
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
        menao={menao}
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
  menao,
  onAdd,
  submitLabel,
  onPicking,
}: {
  works: readonly AppWork[];
  past: readonly { sentOn: string; lines: readonly QuoteLineInput[] }[];
  menao: QuoteShelf | null;
  onAdd: (lines: PickedLine[]) => void;
  submitLabel: (count: number) => string;
  /** Articles déjà choisis : la feuille ne se ferme plus en touchant à côté. */
  onPicking: (picking: boolean) => void;
}) {
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState("");
  const words = useDeferredValue(query);
  /** Articles choisis, dans l'ordre où ils l'ont été, avec la quantité tapée. */
  const [picked, setPicked] = useState<{ article: Article; quantity: string }[]>([]);
  const [calculating, setCalculating] = useState<string | null>(null);
  const quantityRef = useRef<TextInputInstance>(null);
  const list = useRef<FlatListInstance>(null);
  const none = works.length === 0 && past.every((q) => q.lines.length === 0);
  /** Rayon regardé : ses articles, ou la bibliothèque MENAO quand il n'a encore rien à lui. */
  const [source, setSource] = useState<"mine" | "menao">(none ? "menao" : "mine");
  const [shelfAsked, setShelfAsked] = useState<string | null>(null);
  const shelves = useMemo(() => (menao ? shelvesOf(menao) : []), [menao]);
  const shelf = shelves.find((s) => shelfKey(s.shelf) === shelfAsked) ?? shelves[0] ?? null;
  const shared = source === "menao" ? menao : null;
  const searching = words.trim().length > 1;
  const articles = useMemo(() => {
    if (!shared) return articlesOf(works, past, words);
    if (searching) return menaoArticles(shared, searchWorks(shared.index, words, MAX_FOUND));
    const catalogue = shelf ? shared.catalogues.get(shelf.shelf.trade) : undefined;
    if (!catalogue || !shelf) return [];
    return menaoArticles(
      shared,
      shelfWorks(catalogue.works, shelf.shelf, tc.noFamily).map((work) => ({
        ...work,
        trade: catalogue.trade,
      })),
    );
  }, [works, past, words, searching, shared, shelf]);
  /** Sans prix de l'heure, aucun ouvrage MENAO n'a de prix : il se donne ici même. */
  const priceless = shared !== null && shared.settings.hourPriceCents === null;
  const choosing = shared !== null && (priceless || (shelf !== null && !searching));
  const listHeight =
    Math.round(height * (menao ? 0.5 : 0.56)) + (menao && !choosing ? SHELF_ROOM : 0);
  const wrong = picked.some((p) => (parseQuantity(p.quantity) ?? 0) <= 0);

  /** Autre liste : elle se lit depuis le haut. */
  const top = () => list.current?.scrollToOffset({ offset: 0, animated: false });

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
      {menao ? (
        <Segmented
          label={ta.sources}
          options={[
            { value: "mine", label: t.quick.articles },
            { value: "menao", label: fr.proLibrary.views.menao },
          ]}
          value={source}
          onChange={(next) => {
            setSource(next);
            top();
          }}
        />
      ) : null}
      <ListSearch
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          top();
        }}
        placeholder={shared ? tc.search(shared.index.entries.length) : ta.search}
      />
      {shared && priceless ? (
        <MenaoRatesCard rates={shared.settings} onSave={shared.saveRates} />
      ) : shared && shelf && !searching ? (
        <SelectField
          label={tc.familyLabel}
          labelHidden
          value={shelfKey(shelf.shelf)}
          options={shelves.map((s) => ({
            value: shelfKey(s.shelf),
            label: tc.family(s.label, s.count),
            group: s.group,
          }))}
          onChange={(value) => {
            setShelfAsked(value);
            top();
          }}
        />
      ) : null}
      <FlatList
        ref={list}
        data={articles}
        keyExtractor={(article) => article.key}
        // Hauteur fixe : la feuille ne saute pas sous le doigt pendant la recherche.
        style={[styles.list, { height: listHeight }]}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        extraData={[picked, calculating]}
        ItemSeparatorComponent={Separator}
        ListEmptyComponent={
          shared ? (
            shared.failed && !shared.loading ? (
              <View style={styles.retry}>
                <Text style={styles.empty}>{tc.failed}</Text>
                <FicheButton label={tc.retry} variant="secondary" onPress={shared.retry} />
              </View>
            ) : (
              <Text style={styles.empty}>
                {shared.loading ? tc.loading : priceless ? "" : tc.noResult(words)}
              </Text>
            )
          ) : (
            <Text style={styles.empty}>{none ? ta.empty : t.noResult}</Text>
          )
        }
        ListFooterComponent={
          shared && searching && !priceless ? (
            <WidenSearch widen={shared.widen} widening={shared.widening} />
          ) : undefined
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
  retry: { gap: spacing(2), paddingBottom: spacing(4) },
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
