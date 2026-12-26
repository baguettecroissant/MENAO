import {
  type Catalogue,
  type CatalogueWork,
  COMMON_TRADE,
  cataloguePricer,
  DEFAULT_LIBRARY_SETTINGS,
  EXAMPLE_CATALOGUE,
  indexWorks,
  type LibrarySettings,
  mergeWorkIndexes,
  type OwnMenaoPrice,
  type PricedCatalogueWork,
  type WorkIndex,
} from "@menao/core";
import { File, Paths } from "expo-file-system";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { Platform } from "react-native";
import {
  type CatalogueStates,
  type CatalogueStore,
  createCatalogueReader,
  type LoadedCatalogue,
} from "./catalogue-reader";
import { useExamplesActive } from "./examples";
import { saveMenaoRates } from "./library";
import { supabase } from "./supabase";

/**
 * Bibliothèque d'ouvrages MENAO dans l'application (F-378, ADR 0548), comme sur le site : le même
 * contenu pour tous, sans prix, lu métier par métier ; prix, familles et recherche se calculent sur
 * le téléphone avec les réglages et les prix d'achat de l'artisan.
 */

const nameOf = (trade: string) => `menao-ouvrages-${trade}.json`;

/** Dans le cache de l'application : le téléphone peut le vider s'il manque de place. */
const store: CatalogueStore = {
  async read(trade) {
    try {
      if (Platform.OS === "web") return globalThis.localStorage?.getItem(nameOf(trade)) ?? null;
      const file = new File(Paths.cache, nameOf(trade));
      return file.exists ? await file.text() : null;
    } catch {
      return null;
    }
  },
  async write(trade, text) {
    try {
      if (Platform.OS === "web") globalThis.localStorage?.setItem(nameOf(trade), text);
      else await new File(Paths.cache, nameOf(trade)).write(text);
    } catch {
      // Sans copie, le métier se relira à la prochaine ouverture.
    }
  },
};

const reader = createCatalogueReader({
  store,
  fetchTrade: async (trade) => {
    const { data, error } = await supabase.rpc("artisan_menao_catalogue", { p_trade_code: trade });
    return error ? null : data;
  },
});

let example: CatalogueStates | null = null;
/** Mode exemples : le même extrait que la page d'exemple du site ; rien n'est lu ni gardé. */
function exampleStates(): CatalogueStates {
  const loaded = (catalogue: Catalogue): LoadedCatalogue => ({
    catalogue,
    index: indexWorks(
      catalogue.works.map((work): CatalogueWork => ({ ...work, trade: catalogue.trade })),
    ),
  });
  example ??= new Map([
    [EXAMPLE_CATALOGUE.trade, loaded(EXAMPLE_CATALOGUE)],
    [COMMON_TRADE, loaded({ trade: COMMON_TRADE, pricesOn: null, supplies: [], works: [] })],
  ]);
  return example;
}

/** Métiers demandés, lus à l'ouverture de l'écran et relus à son retour s'ils datent. */
function useCatalogueStates(trades: readonly string[]): CatalogueStates {
  const examples = useExamplesActive();
  const states = useSyncExternalStore(reader.subscribe, reader.states, reader.states);
  const key = trades.join(",");
  useFocusEffect(
    useCallback(() => {
      if (!examples && key) reader.want(key.split(","));
    }, [examples, key]),
  );
  return examples ? exampleStates() : states;
}

export type MenaoShelf = {
  /** Catalogues lus, par métier. */
  catalogues: ReadonlyMap<string, Catalogue>;
  /** Ouvrages de ces métiers, prêts à être cherchés. */
  index: WorkIndex<CatalogueWork>;
  /** Ouvrage aux prix de l'artisan : chiffré quand il est montré, une seule fois. */
  price: (work: { code: string; trade: string }) => PricedCatalogueWork | null;
  loading: boolean;
  failed: boolean;
  retry: () => void;
  /** Lit aussi les métiers que l'entreprise ne suit pas ; rien : c'est fait, ou inutile. */
  widen: (() => void) | null;
  widening: boolean;
};

const EMPTY: readonly string[] = [];
const NONE: ReadonlySet<string> = new Set();

/**
 * Les métiers de l'entreprise d'abord (`near`). Tous les autres se lisent à la demande, quand une
 * recherche n'y suffit pas : ils arrivent ensemble, la liste ne bouge qu'une fois. `except` :
 * ouvrages laissés de côté dans la recherche, par code.
 */
export function useMenaoShelf(
  near: readonly string[] | null,
  every: readonly string[],
  settings: LibrarySettings,
  own: readonly OwnMenaoPrice[],
  except: ReadonlySet<string> = NONE,
): MenaoShelf {
  const [wide, setWide] = useState(false);
  const states = useCatalogueStates(near === null ? EMPTY : wide ? every : near);
  const widening = wide && !every.every((trade) => states.has(trade));
  const asked = wide && !widening ? every : (near ?? EMPTY);
  const loaded = useMemo(
    () =>
      asked.flatMap((trade) => {
        const state = states.get(trade);
        return state && state !== "failed" ? [state] : [];
      }),
    [asked, states],
  );
  const index = useMemo(
    () =>
      mergeWorkIndexes(
        loaded.map((l) => l.index),
        except,
      ),
    [loaded, except],
  );
  const price = useMemo(() => {
    const prices = new Map(own);
    const pricers = new Map(
      loaded.map(({ catalogue }) => [
        catalogue.trade,
        // Préparé au premier prix demandé : la plupart des métiers n'en montrent aucun.
        lazy(() => cataloguePricer(catalogue, settings, prices)),
      ]),
    );
    return ({ code, trade }: { code: string; trade: string }) =>
      pricers.get(trade)?.()(code) ?? null;
  }, [loaded, settings, own]);
  const more = near !== null && !wide && every.some((trade) => !near.includes(trade));
  return useMemo(
    () => ({
      catalogues: new Map(loaded.map(({ catalogue }) => [catalogue.trade, catalogue])),
      index,
      price,
      loading: !asked.every((trade) => states.has(trade)),
      failed: asked.some((trade) => states.get(trade) === "failed"),
      retry: reader.retry,
      widen: more ? () => setWide(true) : null,
      widening,
    }),
    [loaded, index, price, asked, states, more, widening],
  );
}

function lazy<T>(make: () => T): () => T {
  let made: { value: T } | null = null;
  return () => (made ??= { value: make() }).value;
}

/** Ce qu'il faut des réglages de l'artisan pour proposer la bibliothèque MENAO dans un devis. */
export type QuoteMenao = {
  /** Ses métiers, puis « Tous métiers », puis les autres. */
  trades: { code: string; label: string; mine: boolean }[];
  settings: LibrarySettings;
  own: OwnMenaoPrice[];
  /** Ouvrages déjà adaptés, par code : pour eux, c'est sa version qui est proposée. */
  adapted: string[];
};

/** Bibliothèque MENAO à portée d'un devis, d'un avenant ou d'une facture. */
export type QuoteShelf = MenaoShelf &
  Pick<QuoteMenao, "trades" | "settings"> & {
    /** Prix de l'heure donné sans quitter le devis : les ouvrages prennent aussitôt leur prix. */
    saveRates: typeof saveMenaoRates;
  };

const NO_PRICES: readonly OwnMenaoPrice[] = [];

/**
 * Les ouvrages MENAO de l'entreprise, à ses prix, sans ceux qu'elle a adaptés. Rien tant que la
 * base n'a pas le catalogue complet. `reload` : relit les réglages après `saveRates`.
 */
export function useQuoteShelf(
  menao: QuoteMenao | null,
  reload: () => Promise<void>,
): QuoteShelf | null {
  const near = useMemo(
    () => (menao ? menao.trades.filter((tr) => tr.mine).map((tr) => tr.code) : null),
    [menao],
  );
  const every = useMemo(() => (menao ? menao.trades.map((tr) => tr.code) : EMPTY), [menao]);
  const adapted = useMemo(() => new Set(menao?.adapted), [menao]);
  const shelf = useMenaoShelf(
    near,
    every,
    menao?.settings ?? DEFAULT_LIBRARY_SETTINGS,
    menao?.own ?? NO_PRICES,
    adapted,
  );
  const saveRates = useCallback<QuoteShelf["saveRates"]>(
    async (rates) => {
      const saved = await saveMenaoRates(rates);
      if (saved) await reload();
      return saved;
    },
    [reload],
  );
  return useMemo(() => {
    if (!menao) return null;
    const catalogues = new Map(
      [...shelf.catalogues].map(([trade, catalogue]) => [
        trade,
        adapted.size > 0
          ? { ...catalogue, works: catalogue.works.filter((w) => !adapted.has(w.code)) }
          : catalogue,
      ]),
    );
    return { ...shelf, catalogues, trades: menao.trades, settings: menao.settings, saveRates };
  }, [shelf, menao, adapted, saveRates]);
}
