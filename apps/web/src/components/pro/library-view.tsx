"use client";

import {
  type Catalogue,
  type MenaoTrade,
  formatCoefficient,
  formatRaise,
  formatRateBp,
  parisToday,
} from "@menao/core";
import { BookOpen, Plus, ReceiptText, Search, TrendingUp, Upload } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type MouseEvent } from "react";
import { ExampleLock } from "@/components/pro/examples";
import { LibrarySettingsForm } from "@/components/pro/library-settings-form";
import { LibrarySupplies } from "@/components/pro/library-supplies";
import { MenaoCatalogue, MenaoCatalogueBoard } from "@/components/pro/menao-catalogue";
import { MenaoChip } from "@/components/pro/menao-chip";
import { RaiseUndo } from "@/components/pro/raise-undo";
import { ButtonLink, Card, CardTitle, StatusBadge, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { Library, LibraryWork } from "@/lib/artisan/library";
import { ownMenaoPrices } from "@/lib/artisan/menao-catalogue";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.library;
const m = t.menao;
const units = fr.pro.quote.unitsShort as Record<string, string>;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);

const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR");
const hours = (milli: number) => `${(milli / 1000).toLocaleString("fr-FR")} h`;

/** Prix tiré de la seule fourchette indicative (ni prix à la main, ni prix d'achat complets). */
const fromRange = (w: LibraryWork) =>
  w.manual_price_cents === null &&
  w.pricing.computedPriceCents === null &&
  w.pricing.range !== null &&
  w.pricing.range.lowCents !== w.pricing.range.highCents;

const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export type LibraryTab = "menao" | "ouvrages" | "fournitures";

type Filters = { view: LibraryTab; query: string; metier: string | null };

/**
 * Bibliothèque d'ouvrages et marge (F-141, ADR 0293) : bibliothèque MENAO (F-378), ouvrages de
 * l'artisan (prix, coût, marge en euros et en taux de marque), fournitures, réglages de chiffrage.
 * Vue partagée par l'espace réel et la page d'exemple (ADR 0364), où les boutons sont visibles
 * mais inactifs. Onglets, métiers et recherche filtrent dans le navigateur, l'adresse suit (mode
 * appli, ADR 0412).
 */
export function LibraryView({
  library,
  view: viewProp,
  query: queryProp,
  metier: metierProp,
  trades,
  catalogue = false,
  sample = null,
  added = null,
  addedTrades = 0,
  imported = null,
  undone = null,
  raise = null,
  invoiceDone = null,
  invoicePrices = { changes: 0, fresh: 0 },
  base = "/pro",
  example = false,
}: {
  library: Library;
  view: LibraryTab;
  query: string;
  /** Filtre demandé : un métier, « miens », ou rien. */
  metier: string | null;
  /** Métiers de la bibliothèque MENAO, avec leur nom et leur nombre d'ouvrages. */
  trades: readonly MenaoTrade[];
  /** Bibliothèque MENAO complète présente dans la base (F-378). */
  catalogue?: boolean;
  /** Page d'exemple : extrait de la bibliothèque MENAO, à la place du catalogue de la base. */
  sample?: Catalogue | null;
  added?: number | null;
  addedTrades?: number;
  imported?: { added: number; updated: number } | null;
  undone?: number | null;
  raise?: { id: string; rateBp: number; works: number; supplies: number; until: string } | null;
  invoiceDone?: { updated: number; added: number } | null;
  /** Prix d'achat repérés dans les factures : changements et nouveautés. */
  invoicePrices?: { changes: number; fresh: number };
  base?: string;
  example?: boolean;
}) {
  // Filtres demandés par l'adresse, puis changés sur place sans aller-retour au serveur.
  const [asked, setAsked] = useState<Filters>({
    view: viewProp,
    query: queryProp,
    metier: metierProp,
  });
  const [filters, setFilters] = useState(asked);
  if (asked.view !== viewProp || asked.query !== queryProp || asked.metier !== metierProp) {
    const next = { view: viewProp, query: queryProp, metier: metierProp };
    setAsked(next);
    setFilters(next);
  }
  const { view, query, metier } = filters;
  const menaoWorks = library.works.filter((w) => w.source === "menao");
  const tradeOf = new Map(trades.map((l) => [l.code, l.label]));
  const tradeFilters = trades.filter((l) => menaoWorks.some((w) => w.trade_code === l.code));
  const ownPrices = useMemo(() => ownMenaoPrices(library.supplies), [library.supplies]);
  const adapted = useMemo(
    () =>
      new Map(library.works.flatMap((w) => (w.menao_code ? [[w.menao_code, w.id] as const] : []))),
    [library.works],
  );
  const filter = metier !== null && (metier === "miens" || tradeOf.has(metier)) ? metier : null;
  const words = plain(query).split(/\s+/).filter(Boolean);
  const works = library.works.filter(
    (w) =>
      words.every((x) => plain(w.designation).includes(x)) &&
      (filter === null || (filter === "miens" ? w.source !== "menao" : w.trade_code === filter)),
  );
  const withCost = library.works.filter((w) => w.pricing.costCents !== null).length;
  // Date du relevé de prix publics le plus récent utilisé par une fourchette affichée.
  const publicDates = library.supplies
    .map((s) => s.public_range?.on)
    .filter((d): d is string => Boolean(d))
    .sort();
  const latestPublic = works.some(fromRange) ? (publicDates.at(-1) ?? null) : null;
  const withMenao = catalogue || sample !== null;
  const root = `${base}/bibliotheque`;
  const hrefOf = (next: Filters) => {
    const params = new URLSearchParams();
    if (withMenao || next.view === "fournitures") params.set("vue", next.view);
    if (next.query) params.set("q", next.query);
    if (next.metier) params.set("metier", next.metier);
    const qs = params.toString();
    return `${root}${qs ? `?${qs}` : ""}` as AnyRoute;
  };
  const apply = (next: Filters) => {
    setFilters(next);
    window.history.replaceState(window.history.state, "", hrefOf(next));
  };
  /** Lien de filtre : sur place au clic simple ; nouvel onglet toujours possible. */
  const filterClick = (next: Filters) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    apply(next);
  };
  const shelf = {
    trades,
    settings: library.settings,
    own: ownPrices,
    mine: adapted,
    filters: { query, metier },
    onFilters: (next: Omit<Filters, "view">) => apply({ view, ...next }),
    hrefOf: (next: Omit<Filters, "view">) => hrefOf({ view, ...next }),
    workHref: (id: string) => `${root}/${id}` as AnyRoute,
  };
  const tabFilters = (v: Filters["view"]): Filters => ({ view: v, query: "", metier: null });
  const chipFilters = (value: string | null): Filters => ({ view, query, metier: value });

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 pt-5 pb-10 sm:px-6">
        {added !== null && (
          <p
            role="status"
            className="flex items-start gap-3.5 rounded-card bg-primary-soft px-[1.125rem] py-3.5 text-[0.90625rem] leading-[1.45]"
          >
            <BookOpen
              aria-hidden="true"
              className="mt-0.5 size-[1.375rem] shrink-0 text-primary-strong"
            />
            <span>
              <b>{m.added(added, addedTrades)}</b> {m.addedNext}
            </span>
          </p>
        )}
        {imported && (
          <p
            role="status"
            className="flex items-start gap-3 rounded-input bg-success-soft px-4 py-3 text-sm text-success"
          >
            <Upload aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              {t.importer.done(
                imported.added,
                imported.updated,
                view === "fournitures" ? "fournitures" : "ouvrages",
              )}
            </span>
          </p>
        )}
        {undone !== null && (
          <p
            role="status"
            className="flex items-start gap-3 rounded-input bg-success-soft px-4 py-3 text-sm text-success"
          >
            <TrendingUp aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{t.raise.undone(undone)}</span>
          </p>
        )}
        {raise && (
          <RaiseUndo
            raiseId={raise.id}
            text={t.raise.done(formatRaise(raise.rateBp), raise.works, raise.supplies)}
            until={raise.until}
          />
        )}
        {invoiceDone && (
          <p
            role="status"
            className="flex items-start gap-3 rounded-input bg-success-soft px-4 py-3 text-sm text-success"
          >
            <ReceiptText aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{t.invoices.done(invoiceDone.updated, invoiceDone.added)}</span>
          </p>
        )}
        {!invoiceDone && (invoicePrices.changes > 0 || invoicePrices.fresh > 0) && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-input bg-primary-soft px-4 py-3 text-sm text-primary-strong">
            <ReceiptText aria-hidden="true" className="size-4 shrink-0" />
            <span className="flex-1">
              {t.invoices.banner(invoicePrices.changes, invoicePrices.fresh)}
            </span>
            <Link
              href={`${root}/prix-factures` as AnyRoute}
              className="font-semibold underline-offset-2 hover:underline"
            >
              {t.invoices.bannerLink}
            </Link>
          </p>
        )}
        {library.seededCount !== null && (
          <p
            role="status"
            className="flex items-start gap-3 rounded-input bg-primary-soft px-4 py-3 text-sm text-primary-strong"
          >
            <BookOpen aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{t.seeded(library.seededCount)}</span>
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label={t.viewsLabel}
            className="flex gap-1 rounded-pill border border-border bg-surface p-1 max-sm:w-full max-sm:overflow-x-auto max-sm:[scrollbar-width:none]"
          >
            {(withMenao
              ? (["menao", "ouvrages", "fournitures"] as const)
              : (["ouvrages", "fournitures"] as const)
            ).map((v) => (
              <Link
                key={v}
                href={hrefOf(tabFilters(v))}
                data-nav="local"
                onClick={filterClick(tabFilters(v))}
                aria-current={view === v ? "page" : undefined}
                className="flex min-h-9 items-center justify-center rounded-pill px-4 text-sm font-medium whitespace-nowrap hover:bg-background aria-[current=page]:bg-ink aria-[current=page]:font-semibold aria-[current=page]:text-surface max-sm:flex-auto max-sm:px-3"
              >
                {t.views[v]}
                {v !== "menao" &&
                  ` (${v === "ouvrages" ? library.works.length : library.supplies.length})`}
              </Link>
            ))}
          </nav>
          {view === "ouvrages" && (
            <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:flex-col max-sm:items-stretch">
              <form role="search" className="relative" onSubmit={(event) => event.preventDefault()}>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  type="search"
                  name="q"
                  value={query}
                  onChange={(event) =>
                    apply({ ...filters, query: event.target.value.slice(0, 100) })
                  }
                  placeholder={t.search}
                  aria-label={t.searchLabel}
                  className={`${inputClasses} !min-h-10 pl-9 sm:!w-56`}
                />
              </form>
              <ExampleLock locked={example}>
                <div className="flex flex-wrap items-center gap-2 max-sm:*:flex-auto">
                  <ButtonLink href={`${root}/importer` as AnyRoute} size="sm" variant="secondary">
                    <Upload aria-hidden="true" className="size-4" />
                    {t.importer.button}
                  </ButtonLink>
                  <ButtonLink href={`${root}/augmenter` as AnyRoute} size="sm" variant="secondary">
                    <TrendingUp aria-hidden="true" className="size-4" />
                    {t.raise.button}
                  </ButtonLink>
                  <ButtonLink href={`${root}/nouveau` as AnyRoute} size="sm">
                    <Plus aria-hidden="true" className="size-4" />
                    {t.newWork}
                  </ButtonLink>
                </div>
              </ExampleLock>
            </div>
          )}
          {view === "fournitures" && (
            <ExampleLock locked={example}>
              <div className="flex flex-wrap items-center gap-2">
                <ButtonLink
                  href={`${root}/importer?type=fournitures` as AnyRoute}
                  size="sm"
                  variant="secondary"
                >
                  <Upload aria-hidden="true" className="size-4" />
                  {t.importer.button}
                </ButtonLink>
                <ButtonLink href={`${root}/augmenter` as AnyRoute} size="sm" variant="secondary">
                  <TrendingUp aria-hidden="true" className="size-4" />
                  {t.raise.button}
                </ButtonLink>
              </div>
            </ExampleLock>
          )}
        </div>

        {view === "menao" ? (
          sample ? (
            <MenaoCatalogueBoard
              {...shelf}
              read={{ catalogues: [sample], loading: false, failed: false, retry: () => {} }}
              locked
            />
          ) : (
            <MenaoCatalogue {...shelf} />
          )
        ) : (
          <div className="@container">
            <div className="grid items-start gap-5 @4xl:grid-cols-[1fr_20rem]">
              <section className="flex min-w-0 flex-col gap-4">
                {view === "ouvrages" && tradeFilters.length > 0 && (
                  <nav aria-label={m.filtersLabel} className="flex flex-wrap gap-1.5">
                    {[
                      { value: null, label: m.all(library.works.length) },
                      ...tradeFilters.map((l) => ({ value: l.code, label: l.label })),
                      {
                        value: "miens",
                        label: m.mine(library.works.length - menaoWorks.length),
                      },
                    ].map((f) => (
                      <Link
                        key={f.value ?? "tous"}
                        href={hrefOf(chipFilters(f.value))}
                        data-nav="local"
                        onClick={filterClick(chipFilters(f.value))}
                        aria-current={filter === f.value ? "page" : undefined}
                        className="flex min-h-9 items-center rounded-pill border border-border bg-surface px-3.5 text-sm font-medium whitespace-nowrap hover:bg-background aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:font-semibold aria-[current=page]:text-surface"
                      >
                        {f.label}
                      </Link>
                    ))}
                  </nav>
                )}
                {view === "fournitures" ? (
                  <ExampleLock locked={example} note>
                    <LibrarySupplies
                      supplies={library.supplies}
                      today={parisToday()}
                      maxAgeMonths={library.settings.priceMaxAgeMonths}
                    />
                  </ExampleLock>
                ) : library.works.length === 0 ? (
                  <p className="rounded-card border border-border bg-surface p-6 text-sm text-muted-foreground">
                    {catalogue ? t.emptyMenao : t.empty}
                  </p>
                ) : works.length === 0 ? (
                  <p className="rounded-card border border-border bg-surface p-6 text-sm text-muted-foreground">
                    {t.noResult}
                  </p>
                ) : (
                  <div
                    // Tableau plus large que le téléphone : il se fait défiler aussi au clavier.
                    tabIndex={0}
                    role="group"
                    aria-label={t.title}
                    className="overflow-x-auto rounded-card border border-border bg-surface shadow-card focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                  >
                    <table className="w-full min-w-[40rem] text-left text-sm">
                      <caption className="sr-only">{t.title}</caption>
                      <thead className="border-b border-border bg-background text-[0.8125rem] text-muted-foreground">
                        <tr>
                          <th scope="col" className="px-4 py-3 font-semibold">
                            {t.columns.work}
                          </th>
                          <th scope="col" className="px-2 py-3 font-semibold">
                            {t.columns.unit}
                          </th>
                          <th scope="col" className="px-2 py-3 text-right font-semibold">
                            {m.pose}
                          </th>
                          <th scope="col" className="px-2 py-3 text-right font-semibold">
                            {menaoWorks.length ? m.indicative : t.columns.price}
                          </th>
                          <th scope="col" className="px-2 py-3 font-semibold">
                            {t.columns.margin}
                          </th>
                          <th scope="col" className="px-4 py-3 font-semibold">
                            {t.columns.origin}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {works.map((w) => (
                          <tr key={w.id} className="border-t border-border hover:bg-background">
                            <td className="px-4 py-3">
                              {example ? (
                                <span className="font-semibold">{w.designation}</span>
                              ) : (
                                <Link
                                  href={`${root}/${w.id}` as AnyRoute}
                                  className="font-semibold hover:underline"
                                >
                                  {w.designation}
                                </Link>
                              )}
                              {w.trade_code && tradeOf.has(w.trade_code) && (
                                <span className="block text-[0.78125rem] text-muted-foreground">
                                  {tradeOf.get(w.trade_code)}
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-3 text-muted-foreground">
                              {units[w.unit] ?? w.unit}
                            </td>
                            <td className="px-2 py-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                              {w.pricing.labor.hoursMilli > 0
                                ? hours(w.pricing.labor.hoursMilli)
                                : "—"}
                            </td>
                            <td className="px-2 py-3 text-right font-semibold whitespace-nowrap tabular-nums">
                              {fromRange(w) && w.pricing.range
                                ? `${money(w.pricing.range.lowCents)} – ${money(w.pricing.range.highCents)}`
                                : w.pricing.priceCents === null
                                  ? "—"
                                  : money(w.pricing.priceCents)}
                            </td>
                            <td className="px-2 py-3 whitespace-nowrap">
                              {w.pricing.marginCents === null || w.pricing.markupBp === null ? (
                                <StatusBadge tone="neutral">{t.costMissing}</StatusBadge>
                              ) : (
                                <StatusBadge
                                  tone={w.pricing.marginCents < 0 ? "danger" : "success"}
                                >
                                  {money(w.pricing.marginCents)} ·{" "}
                                  {formatRateBp(w.pricing.markupBp)}
                                </StatusBadge>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {w.source === "menao" ? (
                                <MenaoChip />
                              ) : (
                                <StatusBadge tone={w.components.length ? "primary" : "neutral"}>
                                  {w.components.length ? t.origin.compose : t.origin[w.source]}
                                </StatusBadge>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-border px-4 py-3 text-sm text-muted-foreground">
                      <span>{t.count(works.length, library.works.length, withCost)}</span>
                      {latestPublic && (
                        <span className="text-xs">{m.sourceFooter(shortDate(latestPublic))}</span>
                      )}
                    </p>
                  </div>
                )}
              </section>
              <div className="flex flex-col gap-4">
                {menaoWorks.length > 0 && (
                  <Card className="flex flex-col gap-2.5">
                    <CardTitle title={m.whereTitle} />
                    <p className="text-sm leading-normal text-label">
                      <b>{m.wherePose}</b>
                      {m.wherePoseText}
                    </p>
                    <p className="text-sm leading-normal text-label">
                      <b>{m.whereSupplies}</b>
                      {m.whereSuppliesText}
                    </p>
                    <p className="text-sm leading-normal text-label">{m.whereOwn}</p>
                    <p className="rounded-input bg-background px-3 py-2.5 text-sm text-muted-foreground">
                      {m.whereNote}
                    </p>
                  </Card>
                )}
                <ExampleLock locked={example} note>
                  <LibrarySettingsForm
                    hourCostCents={library.settings.hourCostCents}
                    hourPriceCents={library.settings.hourPriceCents}
                    coef={formatCoefficient(library.settings.supplyCoefBp)}
                    alertBp={library.settings.marginAlertBp}
                  />
                </ExampleLock>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
