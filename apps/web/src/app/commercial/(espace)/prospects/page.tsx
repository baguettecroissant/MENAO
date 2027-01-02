import {
  PROSPECT_STATUSES,
  TOUR_TRADES,
  isTourTrade,
  formatZoneCodes,
  sectorOfZone,
  sireneDisplayName,
  tourApeCodes,
} from "@menao/core";
import { ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NearMeButton } from "@/components/commercial/near-me-button";
import { EmptyState } from "@/components/empty-state";
import { Alert } from "@/components/ui";
import { ChipLink, ObjRow, Page, Tag, type TagTone } from "@/components/commercial/v3/kit";
import { sentence } from "@/components/commercial/v3/sentence";
import { CallButton, TerrainHead, TerrainMap } from "@/components/commercial/v3/terrain-client";
import { TerrainNav } from "@/components/commercial/v3/terrain-nav";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";
import { NEAR_ME_COOKIE, parseNearMe } from "@/lib/commercial/near-me";
import { parseProspectMap } from "@/lib/commercial/prospect-map-data";
import { hotContactCount } from "@/lib/commercial/team";
import { tradeOf } from "@/lib/commercial/agenda-data";
import { formatDayMonthShort, formatPhone, parisInputValues } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.commercialProspects;
const PATH = "/commercial/prospects";
const PAGE_SIZE = 50;
const FILTERS = ["tous", "miens", "relances", "libres"] as const;
/** Avec une zone (ADR 0207), « Ma zone » en premier et par défaut. */
const ZONE_FILTERS = ["zone", ...FILTERS] as const;
/** « Mes prospects », étape par étape (ADR 0625). */
const STEP_FILTERS = PROSPECT_STATUSES;
type Filter = (typeof ZONE_FILTERS)[number] | (typeof STEP_FILTERS)[number];

export const metadata: Metadata = {
  title: `${fr.commercialField.terrain.title} — MENAO`,
  robots: { index: false },
};

const STATUS_TONES: Record<string, TagTone> = {
  a_contacter: "b",
  rdv_pris: "g",
  demo_faite: "g",
  pas_interesse: "",
};

/** Chez un collègue : ce qui est fait, et par qui. */
const OTHER_TONES: Record<string, TagTone> = {
  a_contacter: "",
  rdv_pris: "o",
  demo_faite: "o",
  pas_interesse: "r",
};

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
  return (qs ? `${PATH}?${qs}` : PATH) as AnyRoute;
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
  const filter: Filter =
    [...filters, ...STEP_FILTERS].find((f) => f === one(params.filtre)) ?? defaultFilter;
  const step = STEP_FILTERS.find((s) => s === filter);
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
  // La carte accompagne la liste à l'ordinateur (F-514).
  const mapped = space.active
    ? await space.supabase.rpc("commercial_prospect_map", {
        p_filter: step ? "miens" : filter,
        p_search: query ?? undefined,
        p_ape: trade ? tourApeCodes([trade]) : undefined,
      })
    : { data: null, error: null };
  const error = listed.error ?? (view === "carte" ? mapped.error : null);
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

  const mine = filter === "miens" || step !== undefined;
  const followed = rows.filter((r) => r.mine).map((r) => r.id);
  const [{ data: hotRows }, { data: stepRows }, { data: phones }] = await Promise.all([
    space.active ? space.supabase.rpc("commercial_hot_contacts") : { data: null },
    space.active && mine ? space.supabase.rpc("commercial_follow_counts") : { data: null },
    // Numéros de mes prospects seulement : ceux des autres ne sortent pas de la base.
    space.active && followed.length > 0
      ? space.supabase.rpc("commercial_phones", { p_prospects: followed })
      : { data: null },
  ]);
  const stepCounts = new Map((stepRows ?? []).map((r) => [r.status, r.nombre]));
  const phoneOf = new Map((phones ?? []).map((r) => [r.id, r.phone]));
  const hotCount = hotContactCount(hotRows);
  const f = fr.advisor.field;
  const tradeLabel = TOUR_TRADES.find((x) => x.code === trade)?.label;
  const zoneName =
    space.zone.join() === "06"
      ? f.allZone
      : (sectorOfZone(space.zone)?.name ?? formatZoneCodes(space.zone));

  const list = (
    <div className="grp">
      <form role="search" action={PATH} className="field">
        {filter !== defaultFilter && <input type="hidden" name="filtre" value={filter} />}
        {trade && <input type="hidden" name="metier" value={trade} />}
        {near && <input type="hidden" name="tri" value="proche" />}
        {view === "carte" && <input type="hidden" name="vue" value="carte" />}
        <Search aria-hidden="true" className="i" />
        <input
          type="search"
          name="q"
          defaultValue={query ?? ""}
          maxLength={100}
          placeholder={f.search}
          aria-label={t.list.searchLabel}
          enterKeyHint="search"
        />
        <button type="submit" className="lnk">
          {f.searchLabel}
        </button>
      </form>
      <nav aria-label={t.list.filtersLabel} className="chips sm">
        {filters.map((key) => (
          <ChipLink
            key={key}
            href={href({ filtre: key, page: 1 })}
            on={key === filter || (key === "miens" && step !== undefined)}
          >
            {t.list.filters[key] ?? key}
          </ChipLink>
        ))}
        <NearMeButton
          active={near !== null}
          onHref={href({ proche: true, page: 1 })}
          offHref={href({ proche: false, page: 1 })}
        />
      </nav>
      {mine && (
        <nav aria-label={t.list.stepsLabel} className="chips sm">
          {STEP_FILTERS.map((key) => (
            // Toucher l'étape choisie : retour à tous mes prospects.
            <ChipLink
              key={key}
              href={href({ filtre: key === filter ? "miens" : key, page: 1 })}
              on={key === filter}
            >
              {t.list.steps[key] ?? key} <b>{stepCounts.get(key) ?? 0}</b>
            </ChipLink>
          ))}
        </nav>
      )}
      <details className="sort">
        <summary>
          {tradeLabel ? f.sorted(tradeLabel) : f.sort}
          <ChevronDown aria-hidden="true" className="i" />
        </summary>
        <nav aria-label={t.list.tradesLabel} className="chips wrap sm">
          {[{ code: null, label: t.list.allTrades }, ...TOUR_TRADES].map((item) => (
            <ChipLink
              key={item.code ?? "tous"}
              href={href({ metier: item.code, page: 1 })}
              on={item.code === trade}
            >
              {item.label}
            </ChipLink>
          ))}
        </nav>
      </details>
      <p className="muted" role="status">
        {error ? t.errors.unavailable : t.list.count(view === "carte" ? mapTotal : total)}
      </p>
      {error || view === "carte" ? null : rows.length === 0 ? (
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
          <ul className="card" aria-label={t.list.listLabel}>
            {rows.map((r) => {
              const name = sireneDisplayName(r.nom);
              const about = sentence(
                tradeOf({ trade: null, ape_code: r.ape_code }),
                sireneDisplayName(r.commune),
              );
              const phone = phoneOf.get(r.id) ?? null;
              const status: { text: string; tone: TagTone } | null = r.mine
                ? { text: t.status[r.status] ?? r.status, tone: STATUS_TONES[r.status] ?? "" }
                : r.followed_by_other
                  ? {
                      text: !r.suivi_par
                        ? t.list.followedByOther
                        : r.status === "a_contacter"
                          ? t.list.followedBy(r.suivi_par)
                          : t.list.stepBy(t.status[r.status] ?? r.status, r.suivi_par),
                      tone: OTHER_TONES[r.status] ?? "o",
                    }
                  : r.stage
                    ? { text: t.stage[r.stage] ?? r.stage, tone: "g" }
                    : r.rge
                      ? { text: t.list.rge, tone: "" }
                      : null;
              const late = r.next_action_at && parisInputValues(r.next_action_at).date < today;
              return (
                <li key={r.id} className="row one-p">
                  <Link href={`${PATH}/${r.id}` as AnyRoute} className="t">
                    <b>{name}</b>
                    {about && <span>{about}</span>}
                    {phone && <span className="n">{formatPhone(phone)}</span>}
                    {r.mine && r.next_action_at && (
                      // Relance d'un jour passé : dite en retard (ADR 0452).
                      <span data-late={late ? "" : undefined}>
                        {(late ? t.list.nextActionLate : t.list.nextAction)(
                          formatDayMonthShort(r.next_action_at),
                        )}
                      </span>
                    )}
                  </Link>
                  {status && <Tag tone={status.tone}>{status.text}</Tag>}
                  {phone ? (
                    <CallButton
                      person={{
                        prospectId: r.id,
                        artisanId: null,
                        name,
                        contact: null,
                        about,
                        phone,
                      }}
                    />
                  ) : (
                    <ChevronRight aria-hidden="true" className="i" />
                  )}
                </li>
              );
            })}
          </ul>
          {pages > 1 && (
            <nav aria-label={t.list.pageOf(page, pages)} className="pages">
              {page > 1 ? (
                <Link href={href({ page: page - 1 })} className="btn w">
                  <ChevronLeft aria-hidden="true" className="i" />
                  {t.list.previous}
                </Link>
              ) : (
                <span />
              )}
              <span className="muted">{t.list.pageOf(page, pages)}</span>
              {page < pages ? (
                <Link href={href({ page: page + 1 })} className="btn w">
                  {t.list.next}
                  <ChevronRight aria-hidden="true" className="i" />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );

  return (
    <Page>
      <TerrainHead small={space.zone.length > 0 ? zoneName : null} />
      <TerrainNav
        active={view === "carte" ? "map" : "meet"}
        hrefs={{
          meet: href({ vue: "liste", page: 1 }),
          map: href({ vue: "carte", page: 1 }),
        }}
      />
      {!space.commercial ? (
        <Alert tone="info">{fr.commercialSpace.missing}</Alert>
      ) : !space.active ? (
        <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
      ) : (
        <>
          {done && <Alert tone="success">{t.detail.doNotContactDone}</Alert>}
          {/* Contacts chauds (ADR 0399) : en tête des artisans à rencontrer. */}
          {hotCount > 0 && (
            <div className="card">
              <ObjRow
                object="cafe"
                title={fr.commercialTeam.hot.tab(hotCount)}
                text={fr.advisor.tools.hot[1]}
                href="/commercial/contacts-chauds"
              />
            </div>
          )}
          <div className="cols even">
            {list}
            {map && (mapTotal > 0 || map.points.length > 0) ? (
              <TerrainMap
                initial={map}
                query={{ filter, q: query, metier: trade }}
                always={view === "carte"}
              />
            ) : (
              view === "carte" && !error && <p className="muted">{t.list.mapEmpty}</p>
            )}
          </div>
        </>
      )}
    </Page>
  );
}
