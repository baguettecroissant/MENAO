import { TOUR_TRADES, apeLabel, isTourTrade, sireneDisplayName, tourApeCodes } from "@menao/core";
import {
  ChevronLeft,
  ChevronRight,
  Droplets,
  Flame,
  Hammer,
  Paintbrush,
  Search,
  Trees,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NearMeButton } from "@/components/commercial/near-me-button";
import { ProspectMap } from "@/components/commercial/prospect-map";
import { TerrainTabs } from "@/components/commercial/terrain-tabs";
import { EmptyState } from "@/components/empty-state";
import { ListFilters, ListPanel, ListRow, type ListTone } from "@/components/list-kit";
import { Alert, Tag, inputClasses } from "@/components/ui";
import { SearchLink } from "@/components/commercial/search-link";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";
import { NEAR_ME_COOKIE, parseNearMe } from "@/lib/commercial/near-me";
import { parseProspectMap } from "@/lib/commercial/prospect-map-data";
import { hotContactCount } from "@/lib/commercial/team";
import { formatDayMonthShort, parisInputValues } from "@/lib/format";

const t = fr.commercialProspects;
const PATH = "/commercial/prospects";
const PAGE_SIZE = 50;
const FILTERS = ["tous", "miens", "relances", "libres"] as const;
/** Avec une zone (ADR 0207), « Ma zone » en premier et par défaut. */
const ZONE_FILTERS = ["zone", ...FILTERS] as const;
type Filter = (typeof ZONE_FILTERS)[number];

export const metadata: Metadata = {
  title: `${fr.commercialField.terrain.title} — MENAO`,
  robots: { index: false },
};

const STATUS_TONES: Record<string, ListTone> = {
  a_contacter: "primary",
  rdv_pris: "success",
  demo_faite: "success",
  pas_interesse: "neutral",
};

/** Métier d'une entreprise en couleur, d'après son code d'activité (ADR 0427). */
function tradeIcon(ape: string | null): { icon: LucideIcon; tone: ListTone } {
  // Sur téléphone, le nom de l'entreprise garde toute la largeur (`wideOnly` à l'appel).
  const code = (ape ?? "").replace(".", "");
  if (code.startsWith("4321")) return { icon: Zap, tone: "warning" };
  if (code.startsWith("4322")) return { icon: Droplets, tone: "primary" };
  if (code.startsWith("433")) return { icon: Paintbrush, tone: "danger" };
  if (code.startsWith("8130")) return { icon: Trees, tone: "success" };
  if (code.startsWith("439") || code.startsWith("41")) return { icon: Hammer, tone: "neutral" };
  return { icon: Wrench, tone: "neutral" };
}

const one = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

/** Adresse de la liste avec ses paramètres utiles (valeurs par défaut omises). */
function listHref(params: {
  q: string | null;
  filtre: Filter;
  defaut: Filter;
  vue: string;
  metier: string | null;
  proche: boolean;
  page?: number;
}) {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.filtre !== params.defaut) search.set("filtre", params.filtre);
  if (params.metier) search.set("metier", params.metier);
  if (params.proche) search.set("tri", "proche");
  if (params.vue === "carte") search.set("vue", "carte");
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const qs = search.toString();
  return (qs ? `${PATH}?${qs}` : PATH) as Route;
}

/**
 * Prospects des commerciaux (F-65, lot 2, ADR 0206) : recherche, filtres (tous, les miens, à
 * relancer, libres), liste paginée ou carte des 500 premiers résultats. Un prospect suivi par un
 * collègue est signalé sans plus de détails. Commercial avec une zone (lot 3, ADR 0207) : filtre
 * « Ma zone » en premier, et par défaut.
 */
export default async function CommercialProspectsPage({
  searchParams,
}: PageProps<"/commercial/prospects">) {
  const params = await searchParams;
  const space = await getCommercialSpace();
  const filters: readonly Filter[] = space.zone.length > 0 ? ZONE_FILTERS : FILTERS;
  const defaultFilter = filters[0] ?? "tous";
  const query = one(params.q)?.trim().slice(0, 100) || null;
  const filter: Filter = filters.find((f) => f === one(params.filtre)) ?? defaultFilter;
  const view = one(params.vue) === "carte" ? "carte" : "liste";
  const page = Math.max(1, Math.min(10_000, Number.parseInt(one(params.page) ?? "", 10) || 1));
  const done = one(params.retire) === "1";
  // Métier (codes APE de la tournée) et tri « près de moi » (position en cookie), ADR 0452.
  const tradeParam = one(params.metier);
  const trade = isTourTrade(tradeParam) ? tradeParam : null;
  const near =
    one(params.tri) === "proche" ? parseNearMe((await cookies()).get(NEAR_ME_COOKIE)?.value) : null;
  const href = (next: {
    filtre?: Filter;
    vue?: string;
    page?: number;
    metier?: string | null;
    proche?: boolean;
  }) =>
    listHref({
      q: query,
      filtre: next.filtre ?? filter,
      defaut: defaultFilter,
      vue: next.vue ?? view,
      metier: next.metier === undefined ? trade : next.metier,
      proche: next.proche ?? near !== null,
      page: next.page,
    });

  // Liste : une page de résultats. Carte (ADR 0510) : la partie de la carte autour de mes
  // prospects (ou de ma zone), rechargée ensuite au fil des déplacements.
  const listed =
    space.active && view === "liste"
      ? await space.supabase.rpc("commercial_prospects", {
          p_search: query ?? undefined,
          p_filter: filter,
          p_limit: PAGE_SIZE,
          p_offset: (page - 1) * PAGE_SIZE,
          p_ape: trade ? tourApeCodes([trade]) : undefined,
          p_lat: near?.lat,
          p_lng: near?.lng,
        })
      : { data: null, error: null };
  const mapped =
    space.active && view === "carte"
      ? await space.supabase.rpc("commercial_prospect_map", {
          p_filter: filter,
          p_search: query ?? undefined,
          p_ape: trade ? tourApeCodes([trade]) : undefined,
        })
      : { data: null, error: null };
  const error = listed.error ?? mapped.error;
  const rows = listed.data ?? [];
  const map = parseProspectMap(mapped.data);
  const mapTotal = map ? map.counts.mine + map.counts.free + map.counts.other : 0;
  const today = parisInputValues(new Date().toISOString()).date;
  const total = rows[0]?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // Page au-delà de la dernière (liste qui a rétréci) : retour à la première.
  if (space.active && !error && view === "liste" && rows.length === 0 && page > 1) {
    redirect(href({ page: 1 }));
  }

  const { data: hotRows } = space.active
    ? await space.supabase.rpc("commercial_hot_contacts")
    : { data: null };
  const hotCount = hotContactCount(hotRows);

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-[1.875rem] leading-[1.05] font-extrabold tracking-[-0.035em] sm:text-[2.5rem]">
              {fr.commercialField.terrain.title}
            </h1>
            <SearchLink className="max-lg:hidden" />
          </div>
          {/* Liste, carte et tournée : trois vues du terrain (ADR 0427). */}
          <TerrainTabs
            active={view === "carte" ? "carte" : "liste"}
            hrefs={{
              liste: href({ vue: "liste", page: 1 }),
              carte: href({ vue: "carte", page: 1 }),
            }}
          />
        </div>
        {/* Contacts chauds (ADR 0399) : en tête des prospects. */}
        {space.active && hotCount > 0 && (
          <Link
            href={"/commercial/contacts-chauds" as Route}
            className="flex items-center gap-3 self-start rounded-full bg-success-soft px-4 py-2 text-sm font-semibold text-success"
          >
            <Flame aria-hidden="true" className="size-4" />
            {fr.commercialTeam.hot.tab(hotCount)}
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        )}

        {!space.commercial ? (
          <Alert tone="info">{fr.commercialSpace.missing}</Alert>
        ) : !space.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : (
          <>
            {done && <Alert tone="success">{t.detail.doNotContactDone}</Alert>}

            <form role="search" action={PATH} className="flex gap-2">
              {filter !== defaultFilter && <input type="hidden" name="filtre" value={filter} />}
              {trade && <input type="hidden" name="metier" value={trade} />}
              {near && <input type="hidden" name="tri" value="proche" />}
              {view === "carte" && <input type="hidden" name="vue" value="carte" />}
              <div className="relative flex-1">
                <label htmlFor="prospect-search" className="sr-only">
                  {t.list.searchLabel}
                </label>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-subtle-foreground"
                />
                <input
                  id="prospect-search"
                  type="search"
                  name="q"
                  defaultValue={query ?? ""}
                  maxLength={100}
                  placeholder={t.list.searchPlaceholder}
                  className={`${inputClasses} min-h-11 rounded-[0.875rem] bg-surface pl-11`}
                />
              </div>
              <button
                type="submit"
                className="inline-flex min-h-11 shrink-0 items-center rounded-button bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                {t.list.search}
              </button>
            </form>

            <ListFilters
              label={t.list.filtersLabel}
              items={filters.map((key) => ({
                href: href({ filtre: key, page: 1 }),
                label: t.list.filters[key] ?? key,
                active: key === filter,
              }))}
            />

            <nav
              aria-label={t.list.tradesLabel}
              className="-mx-4 flex flex-wrap gap-2 px-4 sm:mx-0 sm:px-0 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[scrollbar-width:none]"
            >
              <NearMeButton
                active={near !== null}
                onHref={href({ proche: true, page: 1 })}
                offHref={href({ proche: false, page: 1 })}
              />
              {[{ code: null, label: t.list.allTrades }, ...TOUR_TRADES].map((item) => (
                <Link
                  key={item.code ?? "tous"}
                  href={href({ metier: item.code, page: 1 })}
                  aria-current={item.code === trade ? "page" : undefined}
                  className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-border bg-surface px-3.5 text-sm font-medium whitespace-nowrap text-label hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold aria-[current=page]:text-primary-strong"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground" role="status">
                {error ? t.errors.unavailable : t.list.count(view === "carte" ? mapTotal : total)}
              </p>
            </div>

            {error ? null : view === "carte" ? (
              map && (mapTotal > 0 || map.points.length > 0) ? (
                <ProspectMap initial={map} query={{ filter, q: query, metier: trade }} />
              ) : (
                <p className="text-sm text-muted-foreground">{t.list.mapEmpty}</p>
              )
            ) : rows.length === 0 ? (
              <EmptyState illustration="documents">
                {query
                  ? t.list.empty
                  : filter === "zone"
                    ? t.list.emptyZone
                    : filter === "tous"
                      ? t.list.emptyBase
                      : t.list.empty}
              </EmptyState>
            ) : (
              <>
                <ListPanel label={t.list.listLabel}>
                  {rows.map((r) => {
                    const place = [
                      sireneDisplayName(r.commune),
                      r.code_postal ? `(${r.code_postal})` : null,
                    ]
                      .filter(Boolean)
                      .join(" ");
                    const detail = [
                      r.mine && r.next_action_at
                        ? // Relance d'un jour passé : dite en retard (ADR 0452).
                          (parisInputValues(r.next_action_at).date < today
                            ? t.list.nextActionLate
                            : t.list.nextAction)(formatDayMonthShort(r.next_action_at))
                        : null,
                      apeLabel(r.ape_code) ?? r.ape_code,
                      place,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    const status = r.mine
                      ? {
                          text: t.status[r.status] ?? r.status,
                          tone: STATUS_TONES[r.status] ?? "neutral",
                        }
                      : r.followed_by_other
                        ? { text: t.list.followedByOther, tone: "warning" as const }
                        : r.stage
                          ? { text: t.stage[r.stage] ?? r.stage, tone: "success" as const }
                          : { text: t.list.free, tone: "neutral" as const };
                    return (
                      <ListRow
                        key={r.id}
                        href={`${PATH}/${r.id}`}
                        title={sireneDisplayName(r.nom)}
                        detail={detail}
                        status={status}
                        icon={{ ...tradeIcon(r.ape_code), wideOnly: true }}
                        badge={
                          r.rge ? (
                            <Tag tone="neutral" className="shrink-0">
                              {t.list.rge}
                            </Tag>
                          ) : undefined
                        }
                      />
                    );
                  })}
                </ListPanel>
                {pages > 1 && (
                  <nav
                    aria-label={t.list.pageOf(page, pages)}
                    className="flex items-center justify-between gap-3"
                  >
                    {page > 1 ? (
                      <Link
                        href={href({ page: page - 1 })}
                        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-strong underline-offset-2 hover:underline"
                      >
                        <ChevronLeft aria-hidden="true" className="size-4" />
                        {t.list.previous}
                      </Link>
                    ) : (
                      <span />
                    )}
                    <p className="text-sm text-muted-foreground">{t.list.pageOf(page, pages)}</p>
                    {page < pages ? (
                      <Link
                        href={href({ page: page + 1 })}
                        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-strong underline-offset-2 hover:underline"
                      >
                        {t.list.next}
                        <ChevronRight aria-hidden="true" className="size-4" />
                      </Link>
                    ) : (
                      <span />
                    )}
                  </nav>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
