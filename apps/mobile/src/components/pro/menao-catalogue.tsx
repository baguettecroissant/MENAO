import {
  type CatalogueWork,
  COMMON_TRADE,
  catalogueShelves,
  followedTrades,
  type MenaoTrade,
  type OwnMenaoPrice,
  searchWorks,
  shelfWorks,
} from "@menao/core";
import { Plus } from "lucide-react-native";
import { type ReactNode, useDeferredValue, useMemo, useState } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ListGroup, ListRow, ListSearch } from "@/components/list-kit";
import { FicheButton } from "@/components/pro/fiche-kit";
import { MenaoRatesCard, type MenaoRates } from "@/components/pro/menao-rates";
import { WidenSearch } from "@/components/pro/menao-widen";
import { MenaoWorkSheet } from "@/components/pro/menao-work-sheet";
import { SelectField } from "@/components/pro/tools-kit";
import { ListRowsSkeleton } from "@/components/skeletons";
import { TradeTools } from "@/components/trade-tools";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { type AppLibrary, saveMenaoRates, setMenaoSupplyPrice } from "@/lib/library";
import { type MenaoShelf, useMenaoShelf } from "@/lib/menao-catalogue";
import { Body, toast } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;
const t = fr.proLibrary.catalogue;
const units = fr.proQuote.unitsShort as Record<string, string>;

/** Réponses montrées pour une recherche : au-delà, un mot de plus vaut mieux qu'une page de plus. */
const MAX_RESULTS = 60;
/** Ouvrages montrés d'un coup, puis à chaque « Voir les suivants ». */
const PAGE = 30;

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/**
 * Bibliothèque d'ouvrages MENAO (F-378, ADR 0548), comme sur le site : tous les ouvrages de ses
 * métiers, rangés par famille ou trouvés par la recherche, à ses prix. Prix, familles et recherche
 * se calculent sur le téléphone, même sans réseau une fois la bibliothèque ouverte.
 */
export function MenaoCatalogue({
  trades,
  library,
  onSaved,
  locked = false,
}: {
  trades: readonly MenaoTrade[];
  library: AppLibrary;
  /** Réglage ou prix d'achat enregistré : la bibliothèque se relit. */
  onSaved: () => Promise<void>;
  /** Mode exemples : tout se regarde, rien ne s'enregistre. */
  locked?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const [others, setOthers] = useState(false);
  const [open, setOpen] = useState<{ code: string; trade: string } | null>(null);
  const trade = picked ?? trades.find((tr) => tr.mine)?.code ?? COMMON_TRADE;

  // Réglages et prix donnés ici, avant que la bibliothèque ne soit relue.
  const [rates, setRates] = useState<MenaoRates | null>(null);
  const [typed, setTyped] = useState<ReadonlyMap<string, number | null>>(new Map());
  const [read, setRead] = useState(library);
  if (read !== library) {
    setRead(library);
    setRates(null);
    setTyped(new Map());
  }
  const settings = useMemo(() => ({ ...library.settings, ...rates }), [library.settings, rates]);
  const prices = useMemo<OwnMenaoPrice[]>(() => {
    const all = new Map(library.own);
    for (const [code, priceCents] of typed) {
      if (priceCents === null) all.delete(code);
      else all.set(code, { priceCents, wasteBp: all.get(code)?.wasteBp ?? 0 });
    }
    return [...all];
  }, [library.own, typed]);
  const own = useMemo(() => new Map(prices), [prices]);
  const adapted = useMemo(
    () => new Set(library.works.flatMap((w) => (w.menaoCode ? [w.menaoCode] : []))),
    [library.works],
  );

  const near = useMemo(() => [...new Set([...followedTrades(trades), trade])], [trades, trade]);
  const every = useMemo(() => [...trades.map((tr) => tr.code), COMMON_TRADE], [trades]);
  const shelf = useMenaoShelf(near, every, settings, prices);
  const catalogue = shelf.catalogues.get(trade) ?? null;

  const words = useDeferredValue(query);
  const searching = words.trim().length > 1;
  const found = useMemo(
    () => (searching ? searchWorks(shelf.index, words, MAX_RESULTS + 1) : []),
    [shelf.index, words, searching],
  );
  const shelves = useMemo(
    () =>
      catalogue ? catalogueShelves(catalogue, { essentials: t.essentials, other: t.noFamily }) : [],
    [catalogue],
  );
  const shown = shelves.find((s) => s.shelf.family === family) ?? shelves[0] ?? null;
  const listed = useMemo(
    () =>
      catalogue && shown
        ? shelfWorks(catalogue.works, shown.shelf, t.noFamily).map((w) => ({ ...w, trade }))
        : [],
    [catalogue, shown, trade],
  );

  const labelOf = (code: string) =>
    code === COMMON_TRADE ? t.common : (trades.find((tr) => tr.code === code)?.label ?? "");
  const opened = open ? shelf.price(open) : null;
  const show = (work: { code: string; trade: string }) => {
    // La fiche passerait sous le clavier de la recherche.
    Keyboard.dismiss();
    setOpen({ code: work.code, trade: work.trade });
  };

  async function saveRates(next: MenaoRates): Promise<boolean> {
    setRates(next);
    if (!(await saveMenaoRates(next))) {
      setRates(null);
      return false;
    }
    toast.success(t.rates.saved);
    void onSaved();
    return true;
  }

  async function savePrice(code: string, priceCents: number | null): Promise<boolean> {
    if (!(await setMenaoSupplyPrice(code, priceCents))) return false;
    setTyped((now) => new Map(now).set(code, priceCents));
    void onSaved();
    return true;
  }

  const cards = [
    ...trades.filter((tr) => tr.mine),
    ...trades.filter((tr) => !tr.mine && (others || tr.code === trade)),
    // Absents de l'extrait montré en exemple.
    ...(locked ? [] : [{ code: COMMON_TRADE, label: t.common, works: 0 }]),
  ];

  return (
    <>
      <ListSearch
        value={query}
        onChangeText={(value) => setQuery(value.slice(0, 100))}
        placeholder={t.search(shelf.index.entries.length)}
      />
      {searching ? (
        <Works
          key="recherche"
          title={
            found.length > 0 ? t.results(Math.min(found.length, MAX_RESULTS), words) : undefined
          }
          hint={found.length > MAX_RESULTS ? t.firstResults(MAX_RESULTS) : undefined}
          works={found.slice(0, MAX_RESULTS)}
          price={shelf.price}
          adapted={adapted}
          placeOf={(w) => `${labelOf(w.trade)} · ${w.family ?? t.noFamily}`}
          onOpen={show}
          loading={shelf.loading && found.length === 0}
          empty={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{t.noResult(words)}</Text>
              <Body muted>{t.noResultHint}</Body>
            </View>
          }
          after={<WidenSearch widen={shelf.widen} widening={shelf.widening} />}
        />
      ) : (
        <>
          <MenaoRatesCard rates={settings} onSave={saveRates} locked={locked} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            role="tablist"
            aria-label={fr.proLibrary.filtersLabel}
            style={styles.trades}
            contentContainerStyle={styles.tradesContent}
          >
            {cards.map((tr) => (
              <TradeCard
                key={tr.code}
                code={tr.code}
                label={tr.label}
                count={shelf.catalogues.get(tr.code)?.works.length ?? tr.works}
                active={tr.code === trade}
                onPress={() => {
                  setPicked(tr.code);
                  setFamily(null);
                }}
              />
            ))}
            {!others && trades.some((tr) => !tr.mine) ? (
              <Pressable
                role="button"
                onPress={() => setOthers(true)}
                style={({ pressed }) => [styles.others, pressed && styles.pressed]}
              >
                <Plus size={16} color={colors.label} />
                <Text style={styles.othersLabel}>{t.others}</Text>
              </Pressable>
            ) : null}
          </ScrollView>
          {shelf.failed && !catalogue ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{t.failed}</Text>
              <FicheButton label={t.retry} variant="secondary" onPress={shelf.retry} />
            </View>
          ) : (
            <>
              {shown ? (
                <SelectField
                  label={t.familyLabel}
                  value={shown.shelf.family ?? ""}
                  options={shelves.map((s) => ({
                    value: s.shelf.family ?? "",
                    label: t.family(s.label, s.count),
                  }))}
                  onChange={(value) => setFamily(value || null)}
                />
              ) : null}
              <Works
                key={`${trade}-${shown?.label}`}
                works={listed}
                price={shelf.price}
                adapted={adapted}
                onOpen={show}
                loading={!catalogue}
              />
            </>
          )}
          {catalogue?.pricesOn ? (
            <Body muted>{t.pricesOn(longDate(catalogue.pricesOn))}</Body>
          ) : null}
        </>
      )}
      <MenaoWorkSheet
        work={opened}
        catalogue={opened ? (shelf.catalogues.get(opened.trade) ?? null) : null}
        settings={settings}
        own={own}
        adapted={opened !== null && adapted.has(opened.code)}
        onPrice={savePrice}
        onClose={() => setOpen(null)}
        locked={locked}
      />
    </>
  );
}

/** Un métier, avec ses outils ; `active` : celui que l'on regarde. */
function TradeCard({
  code,
  label,
  count,
  active,
  onPress,
}: {
  code: string;
  label: string;
  count: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="tab"
      aria-selected={active}
      aria-label={count > 0 ? `${label}, ${t.works(count)}` : label}
      onPress={() => {
        if (!active) haptic.select();
        onPress();
      }}
      style={({ pressed }) => [
        styles.trade,
        active && styles.tradeActive,
        pressed && styles.pressed,
      ]}
    >
      <TradeTools
        trade={code === COMMON_TRADE ? null : code}
        seed={code}
        size={44}
        style={styles.tools}
      />
      <View>
        <Text style={styles.tradeLabel}>{label}</Text>
        {count > 0 ? <Text style={styles.tradeCount}>{t.works(count)}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Ouvrages d'une famille ou d'une recherche, à ses prix. */
function Works({
  title,
  hint,
  works,
  price,
  adapted,
  placeOf,
  onOpen,
  loading,
  empty = null,
  after = null,
}: {
  title?: string;
  hint?: string;
  works: readonly CatalogueWork[];
  price: MenaoShelf["price"];
  adapted: ReadonlySet<string>;
  /** Métier et famille sous le nom, dans les réponses d'une recherche. */
  placeOf?: (work: CatalogueWork) => string;
  onOpen: (work: CatalogueWork) => void;
  loading: boolean;
  empty?: ReactNode;
  after?: ReactNode;
}) {
  const [count, setCount] = useState(PAGE);
  if (loading) return <ListRowsSkeleton />;
  const rest = works.length - count;
  return (
    <>
      {title ? (
        <Text role="heading" style={styles.heading}>
          {title}
        </Text>
      ) : null}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {works.length === 0 ? (
        empty
      ) : (
        <ListGroup>
          {works.slice(0, count).map((work) => {
            const cents = price(work)?.pricing.priceCents ?? null;
            const time =
              work.hoursMilli > 0 ? t.hours((work.hoursMilli / 1000).toLocaleString("fr-FR")) : "";
            return (
              <ListRow
                key={work.code}
                title={work.designation}
                titleLines={4}
                detail={
                  <>
                    <Text style={styles.price}>{cents === null ? "—" : formatCents(cents)}</Text>
                    {t.per(units[work.unit] ?? work.unit)}
                    {time && ` · ${time}`}
                    {placeOf && `\n${placeOf(work)}`}
                  </>
                }
                badge={
                  adapted.has(work.code) ? <Text style={styles.adapted}>{t.adapted}</Text> : null
                }
                onPress={() => onOpen(work)}
              />
            );
          })}
        </ListGroup>
      )}
      {rest > 0 ? (
        <FicheButton
          label={t.more(Math.min(rest, PAGE))}
          variant="secondary"
          onPress={() => setCount((n) => n + PAGE)}
        />
      ) : null}
      {after}
    </>
  );
}

const styles = StyleSheet.create({
  // Les cartes de métier défilent jusqu'au bord de l'écran.
  trades: { flexGrow: 0, marginHorizontal: -spacing(5) },
  tradesContent: { gap: spacing(2), paddingHorizontal: spacing(5) },
  trade: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    minHeight: 58,
    paddingLeft: 6,
    paddingRight: spacing(3.5),
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tradeActive: { borderColor: colors.primary, backgroundColor: colors["primary-softer"] },
  tools: { borderRadius: 10 },
  tradeLabel: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  tradeCount: {
    fontFamily: font.regular,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
    color: colors["muted-foreground"],
  },
  others: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    minHeight: 58,
    paddingHorizontal: spacing(4),
    borderRadius: radius.input,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors["border-strong"],
  },
  othersLabel: { fontFamily: font.semibold, fontSize: 15, color: colors.label },
  pressed: { opacity: 0.7 },
  heading: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  hint: {
    marginTop: -spacing(2),
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  empty: { gap: spacing(2), paddingVertical: spacing(4) },
  emptyTitle: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  price: { fontFamily: font.semibold, color: colors.label },
  adapted: {
    alignSelf: "flex-start",
    marginTop: 4,
    overflow: "hidden",
    borderRadius: radius.pill,
    backgroundColor: colors["primary-soft"],
    paddingHorizontal: spacing(2),
    paddingVertical: 2,
    fontFamily: font.semibold,
    fontSize: 12,
    color: colors["primary-strong"],
  },
});
