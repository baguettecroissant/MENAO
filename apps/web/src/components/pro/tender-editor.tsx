"use client";

import {
  dpgfUnit,
  formatEurosInput,
  formatQuantity,
  headingsOf,
  lineTotalHtCents,
  markOptions,
  parseEuros,
  parseQuantity,
  planControl,
  type PricedDpgfLine,
  tenderGaps,
  tenderLotProgress,
  tenderOptionGroups,
  tenderTotals,
  titlesAbove,
  tradesOfRows,
} from "@menao/core";
import {
  Check,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  ListChecks,
  NotebookPen,
  Plus,
  Ruler,
  Send,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { lazy, type ReactNode, Suspense, useActionState, useMemo, useRef, useState } from "react";
import { Drawer } from "@/components/drawer";
import { Ring } from "@/components/pro/live/live-kit";
import { PlanSheetButton } from "@/components/pro/plan-sheet-button";
import { PurchaseListRow } from "@/components/pro/purchase-list-drawer";
import {
  CctpDrawer,
  CctpLink,
  type CctpView,
  TenderCctpBar,
  pageOf,
  useTenderCctp,
} from "@/components/pro/tender-cctp";
import {
  type ControlPlans,
  PlanQuantity,
  planOffers,
  TenderControl,
} from "@/components/pro/tender-control";
import { TenderAddedPost, TenderAddPost } from "@/components/pro/tender-add-post";
import { MeasureButton, waysOf } from "@/components/pro/line-measure-button";
import { FindPrice, TenderPriceFinder } from "@/components/pro/tender-price-finder";
import { TenderLineDetail, TenderPriceBadge } from "@/components/pro/tender-price-source";
import {
  QuoteTile,
  TenderFollowUp,
  type TenderNext,
  TenderWon,
} from "@/components/pro/tender-next";
import {
  TenderRevision,
  TenderVersionBar,
  TenderVersionDrawer,
} from "@/components/pro/tender-version";
import { useTenderPlace } from "@/components/pro/tender-place";
import {
  Alert,
  Button,
  Card,
  CardTitle,
  StatusBadge,
  buttonClasses,
  focusRing,
  inputClasses,
} from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveTender } from "@/lib/artisan/tender-actions";
import type { TenderDocument } from "@/lib/artisan/tender-documents";
import type { TenderLine, TenderVersion } from "@/lib/artisan/tenders";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";

const LineMeasureDialog = lazy(() =>
  import("@/components/pro/line-measure").then((m) => ({ default: m.LineMeasureDialog })),
);
const TenderOptions = lazy(() =>
  import("@/components/pro/tender-options").then((m) => ({ default: m.TenderOptions })),
);
const NewQuoteDrawer = lazy(() =>
  import("@/components/pro/clients/new-quote-drawer").then((m) => ({ default: m.NewQuoteDrawer })),
);
const TenderMemo = lazy(() =>
  import("@/components/pro/tender-memo").then((m) => ({ default: m.TenderMemo })),
);

const t = fr.pro.tenders;
const sh = t.board.sheet;
const ORANGE = "#c2410c";
const lotKey = (lot: string | null) => lot?.trim() || "";
type Filter = "toPrice" | "gaps" | "revised";
const QUANTITY_TONES = {
  plan: "success",
  calcul: "primary",
  photo: "warning",
  manque: "warning",
  saisi: "neutral",
  // Mesurée à l'échelle sur un contour tracé (F-159, lot 2) : une estimation, à vérifier.
  estime: "warning",
  // Tracée à la main par l'artisan sur le plan (lot 3).
  trace: "neutral",
  // Total des pièces mesurées, une pièce restant à compléter (ADR 0329).
  partiel: "warning",
  // Nombre de symboles comptés sur le plan (ADR 0336).
  compte: "success",
  compte_verif: "warning",
} as const;
/** Téléphone : un poste est une fiche (désignation, puis quantité, prix et total alignés). */
const ROW =
  "max-md:grid max-md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] max-md:items-end max-md:gap-x-2.5 max-md:gap-y-2.5 max-md:px-4 max-md:py-4";
const CAPTION = "mb-1 block text-left text-xs text-muted-foreground md:hidden";
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);

const NO_DOCUMENTS: TenderDocument[] = [];
const NO_TRADES: readonly string[] = [];

type Draft = { quantity: string; price: string };
const draftOf = (l: TenderLine): Draft => ({
  quantity: l.quantity_milli === null ? "" : formatQuantity(l.quantity_milli),
  price: l.unit_price_ht_cents === null ? "" : formatEurosInput(l.unit_price_ht_cents),
});

/**
 * DPGF chiffré (ADR 0287) : quantité de l'architecte, quantité retenue et prix unitaire de chaque
 * poste, avec l'origine du prix (ancien devis ou saisi), totaux et écarts recalculés à la frappe.
 * Le même écran sert au DPGF reçu et à celui fait depuis des plans (F-389) ; sur téléphone, chaque
 * poste devient une fiche : désignation, quantité, prix et total se lisent ensemble.
 */
export function TenderEditor({
  tenderId,
  lines,
  vatRateBp,
  vatOptions,
  sourceKind,
  exportLocked = false,
  checkSlot,
  hasSheet = false,
  example = false,
  editable = false,
  control,
  written,
  plansSlot,
  version,
  measurable = false,
  optionable = false,
  next,
}: {
  tenderId: string;
  lines: TenderLine[];
  vatRateBp: number;
  vatOptions: readonly number[];
  /**
   * Fichier de l'architecte : Excel (réécrit tel quel) ou PDF (classeur MENAO, ADR 0288) ; ou DPGF
   * créé depuis les plans (ADR 0292) : origine et calcul de chaque quantité.
   */
  sourceKind: "xlsx" | "pdf" | "plan" | null;
  /** Export bloqué tant que l'artisan n'a pas vérifié les quantités (DPGF créé depuis les plans). */
  exportLocked?: boolean;
  /** Case « J'ai vérifié les quantités », affichée avec l'export. */
  checkSlot?: ReactNode;
  /** Quelque chose est placé sur les plans : le plan métré se télécharge (F-386). */
  hasSheet?: boolean;
  /** Page d'exemple (ADR 0365) : les prix se saisissent, rien ne s'enregistre ni ne s'exporte. */
  example?: boolean;
  /** Un poste oublié par l'architecte s'ajoute (F-388). */
  editable?: boolean;
  /** Plans reliés au DPGF (F-387) : ses quantités sont comparées à ce qu'ils mesurent. */
  control?: { plans: ControlPlans; project: string; company: string };
  /** Cahier des charges (F-391) : l'article de l'architecte sous chaque poste. */
  written?: { artisanId: string; documents: TenderDocument[] };
  /** Aucun plan relié : de quoi en ajouter, à côté du cahier des charges (F-395). */
  plansSlot?: ReactNode;
  /** DPGF reçu : il se remplace par sa nouvelle version (F-396) ; `last` : la dernière, à voir. */
  version?: { artisanId: string; last: TenderVersion | null };
  /** La base garde une quantité mesurée sur les plans (F-404). */
  measurable?: boolean;
  /** La base garde les options choisies par l'artisan (F-414). */
  optionable?: boolean;
  /** Suite de l'offre : rendue, obtenue, passée en devis (F-415). */
  next?: TenderNext;
}) {
  const fromPlan = sourceKind === "plan";
  const [state, formAction, pending] = useActionState(reachAction(saveTender), initialFormState);
  const [vat, setVat] = useState(vatRateBp);
  // Saisies de l'artisan ; un poste ajouté depuis arrive avec ses valeurs.
  const [edits, setEdits] = useState<Record<string, Draft>>({});
  const drafts = useMemo(
    () =>
      Object.fromEntries(
        lines.filter((l) => l.kind === "poste").map((l) => [l.id, edits[l.id] ?? draftOf(l)]),
      ),
    [lines, edits],
  );
  const [dirty, setDirty] = useState(false);
  const [quoting, setQuoting] = useState(false);

  const parsed = useMemo(
    () =>
      lines.map((l) => {
        const d = drafts[l.id];
        const quantityMilli = d ? (d.quantity.trim() ? parseQuantity(d.quantity) : null) : null;
        const unitPriceHtCents = d ? (d.price.trim() ? parseEuros(d.price) : null) : null;
        return { line: l, quantityMilli, unitPriceHtCents };
      }),
    [lines, drafts],
  );
  // Options et variantes (F-414) : chiffrées comme le reste, hors du total.
  const [optional, options] = useMemo(
    () =>
      [
        new Set(markOptions(lines).flatMap((l) => (l.isOption ? [l.id] : []))),
        tenderOptionGroups(lines),
      ] as const,
    [lines],
  );
  const amounts = parsed.map((p) => ({
    kind: p.line.kind,
    isOption: optional.has(p.line.id),
    quantityMilli: p.quantityMilli,
    architectQuantityMilli: p.line.architect_quantity_milli,
    unitPriceHtCents: p.unitPriceHtCents,
  }));
  const totals = tenderTotals(amounts, vat);
  const gaps = tenderGaps(amounts);
  const missingQuantities = parsed.filter(
    (p) => p.line.kind === "poste" && p.quantityMilli === null,
  ).length;
  // Origine d'une quantité prise sur les plans ; corrigée à l'écran, elle devient « Saisi ».
  const originOf = ({ line, quantityMilli }: (typeof parsed)[number]) =>
    quantityMilli !== line.quantity_milli ? "saisi" : (line.quantity_source ?? "manque");
  const fromOrigin = (origin: string) =>
    fromPlan ? parsed.filter((p) => p.line.kind === "poste" && originOf(p) === origin).length : 0;
  const partial = fromOrigin("partiel");
  const photo = fromOrigin("photo");
  const toCheck = [
    fromPlan && missingQuantities > 0 ? t.plan.checkMissing(missingQuantities, totals.posts) : null,
    partial > 0 ? t.plan.checkPartial(partial) : null,
    photo > 0 ? t.plan.checkPhoto(photo) : null,
  ].filter((x): x is string => x !== null);
  const invalid = parsed.some(
    (p) =>
      p.line.kind === "poste" &&
      ((drafts[p.line.id]?.quantity.trim() && p.quantityMilli === null) ||
        (drafts[p.line.id]?.price.trim() && p.unitPriceHtCents === null)),
  );
  // Lot 103 (ADR 0445) : avancement par lot, lot affiché et filtres « À chiffrer » / « Écarts ».
  const lots = tenderLotProgress(
    parsed.map((p) => ({
      kind: p.line.kind,
      lot: p.line.lot,
      designation: p.line.designation,
      quantityMilli: p.quantityMilli,
      unitPriceHtCents: p.unitPriceHtCents,
    })),
  );
  const [lot, setLot] = useState<string | null>(null);
  // Les postes d'un filtre sont fixés au clic : un poste qu'on chiffre ne disparaît pas sous les doigts.
  const [filter, setFilter] = useState<{ kind: Filter; ids: ReadonlySet<string> } | null>(null);
  const isChanged = (p: (typeof parsed)[number]) =>
    p.quantityMilli !== null &&
    p.line.architect_quantity_milli !== null &&
    p.quantityMilli !== p.line.architect_quantity_milli;
  const pick = (kind: Filter | null) =>
    setFilter(
      kind === null
        ? null
        : {
            kind,
            ids: new Set(
              parsed
                .filter(
                  (p) =>
                    p.line.kind === "poste" &&
                    (kind === "toPrice"
                      ? p.quantityMilli === null || p.unitPriceHtCents === null
                      : kind === "revised"
                        ? p.line.revision
                        : isChanged(p)),
                )
                .map((p) => p.line.id),
            ),
          },
    );
  const shownPosts = new Set(
    parsed
      .filter(
        (p) =>
          p.line.kind === "poste" &&
          (lot === null || lotKey(p.line.lot) === lot) &&
          (!filter || filter.ids.has(p.line.id)),
      )
      .map((p) => p.line.id),
  );
  const titles = titlesAbove(lines, (at) => shownPosts.has(lines[at]?.id ?? ""));
  // Poste en option sous un titre de l'offre de base : l'étiquette est sur sa ligne.
  const alone = new Set<string>();
  for (const { title, posts } of options) {
    // Le titre qui annonce l'option se lit au-dessus de ses postes, même s'il ouvre d'autres titres.
    if (title !== null && posts.some((at) => shownPosts.has(lines[at]?.id ?? "")))
      titles.add(title);
    if (title === null) for (const at of posts) alone.add(lines[at]?.id ?? "");
  }
  const rows = parsed.filter((p, at) =>
    p.line.kind === "poste" ? shownPosts.has(p.line.id) : titles.has(at),
  );
  const current = lot === null ? null : lots.find((l) => l.lot === lot);
  const subtotal =
    lot === null
      ? null
      : parsed.reduce(
          (sum, p) =>
            p.line.kind === "poste" &&
            lotKey(p.line.lot) === lot &&
            !optional.has(p.line.id) &&
            p.quantityMilli !== null &&
            p.unitPriceHtCents !== null
              ? sum + lineTotalHtCents(p.quantityMilli, p.unitPriceHtCents)
              : sum,
          0,
        );
  const share = totals.posts > 0 ? totals.priced / totals.posts : 0;
  const showGaps = !fromPlan && gaps.changed > 0;
  const revised = lines.filter((l) => l.revision).length;

  const change = (id: string, field: keyof Draft, value: string) => {
    const line = lines.find((l) => l.id === id);
    if (!line) return;
    setEdits((all) => ({ ...all, [id]: { ...(all[id] ?? draftOf(line)), [field]: value } }));
    setDirty(true);
  };
  // Contrôle sur les plans : quantités de l'architecte, au prix saisi à l'écran.
  const plans = control?.plans;
  const headings = useMemo(() => headingsOf(lines), [lines]);
  const compared = useMemo(
    () =>
      plans &&
      planControl({
        ...plans,
        lines: parsed
          .map((p, i) => ({ ...p, heading: headings[i] ?? null }))
          .filter((p) => p.line.kind === "poste")
          .map((p) => ({
            id: p.line.id,
            code: p.line.code,
            designation: p.line.designation,
            lot: p.line.lot,
            heading: p.heading,
            unitLabel: p.line.unit_label,
            quantityMilli: p.line.architect_quantity_milli,
            unitPriceHtCents: p.unitPriceHtCents,
            isOption: optional.has(p.line.id),
          })),
      }),
    [plans, parsed, headings, optional],
  );
  const offers = useMemo(() => planOffers(compared), [compared]);
  const payload = JSON.stringify(
    parsed
      .filter((p) => p.line.kind === "poste")
      .map((p) => ({
        id: p.line.id,
        quantityMilli: p.quantityMilli,
        unitPriceHtCents: p.unitPriceHtCents,
      })),
  );
  const place = useTenderPlace();
  const base = `${place.base}/${tenderId}`;
  const showLots = lots.length > 1;
  const cctp = useTenderCctp(written?.documents ?? NO_DOCUMENTS, lines);
  const [cctpView, setCctpView] = useState<CctpView>(null);
  const postsRef = useRef<HTMLDivElement>(null);
  /** Tiroir du mémoire technique (F-401). */
  const [memo, setMemo] = useState(false);
  /** Tiroir des options et variantes (F-414). */
  const [choosing, setChoosing] = useState(false);
  /** Poste dont l'artisan cherche le prix (F-400). */
  const [finding, setFinding] = useState<TenderLine | null>(null);
  /** Poste que l'artisan mesure sur les plans (F-404), les siens ou ceux reliés au DPGF reçu. */
  const [measuring, setMeasuring] = useState<TenderLine | null>(null);
  const planTenderId = fromPlan ? tenderId : plans?.id;
  const measures = measurable && !example && !!planTenderId;
  const trades = useMemo(() => tradesOfRows(lines), [lines]);
  // Un prix corrigé à l'écran est celui de l'artisan, même pas encore enregistré.
  const pricedLines = (): PricedDpgfLine[] =>
    parsed.map(({ line, quantityMilli, unitPriceHtCents }) => {
      const proposed = unitPriceHtCents === line.unit_price_ht_cents;
      return {
        id: line.id,
        kind: line.kind,
        lot: line.lot,
        code: line.code,
        designation: line.designation,
        unit: dpgfUnit(line.unit_label),
        unitLabel: line.unit_label,
        architectQuantityMilli: line.architect_quantity_milli,
        quantityMilli,
        unitPriceHtCents,
        priceSource: proposed ? line.price_source : "manuel",
        priceReference: proposed ? line.price_reference : null,
        added: line.added,
        option: line.option,
      };
    });
  const optionRows = () =>
    parsed.map(({ line, quantityMilli, unitPriceHtCents }) => ({
      id: line.id,
      kind: line.kind,
      lot: line.lot,
      code: line.code,
      designation: line.designation,
      added: line.added,
      isOption: optional.has(line.id),
      amountCents:
        quantityMilli !== null && unitPriceHtCents !== null
          ? lineTotalHtCents(quantityMilli, unitPriceHtCents)
          : null,
    }));

  return (
    <div className="flex flex-col gap-6">
      {next?.status === "retenu" && (
        <TenderWon chantierId={next.chantierId} disabled={dirty} onQuote={() => setQuoting(true)} />
      )}
      {/* Repères : avancement en anneau, total, puis les écarts seulement s'il y en a (F-389). Sur
          téléphone, la barre du bas les dit déjà : les postes arrivent plus vite (F-395). */}
      <section
        aria-label={t.figuresLabel}
        className={`grid grid-cols-2 gap-px max-md:hidden overflow-hidden rounded-[1.375rem] border border-border bg-border shadow-card ${
          showGaps ? "lg:grid-cols-3" : ""
        }`}
      >
        <Figure
          visual={
            <Ring
              share={share}
              label={`${Math.round(share * 100)} %`}
              color={totals.toPrice === 0 ? "var(--color-success)" : ORANGE}
              size={54}
              stroke={5}
            />
          }
          label={sh.progress}
          value={sh.progressValue(totals.priced, totals.posts)}
          hint={sh.progressHint(totals.toPrice)}
          color={totals.toPrice > 0 ? ORANGE : undefined}
        />
        <Figure
          label={t.figures.totalHt}
          value={money(totals.totalHtCents)}
          hint={t.figures.totalTtc(money(totals.totalTtcCents))}
        />
        {showGaps && (
          <Figure
            label={t.figures.gaps}
            value={String(gaps.changed)}
            hint={t.figures.gapsHint(
              gaps.underestimatedHtCents > 0 ? money(gaps.underestimatedHtCents) : null,
            )}
            color={ORANGE}
            className="max-lg:col-span-2"
          />
        )}
      </section>
      {/* Refonte « Nette » (lot 51, maquette DpgfTableau) : le risque d'un forfait sous-estimé. */}
      {!fromPlan && !compared && gaps.underestimatedHtCents > 0 && (
        <p
          role="status"
          className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[1.125rem] border border-[#fed7aa] bg-[#fff7ed] px-5 py-3.5 text-[0.90625rem]"
        >
          <TriangleAlert aria-hidden="true" className="size-5 shrink-0" style={{ color: ORANGE }} />
          <span className="min-w-0 flex-1">
            <b>{t.riskTitle(gaps.underestimated)}</b>{" "}
            <span className="text-label">{t.riskText}</span>
          </span>
          {/* Sur téléphone, le montant passe sous le texte au lieu de l'écraser. */}
          <b className="tabular-nums max-sm:basis-full max-sm:pl-9" style={{ color: ORANGE }}>
            {t.riskAmount(money(gaps.underestimatedHtCents))}
          </b>
        </p>
      )}

      {version?.last && (
        <TenderVersionBar
          tenderId={tenderId}
          version={version.last}
          lines={lines}
          totalHtCents={totals.totalHtCents}
          onShow={() => {
            setLot(null);
            pick("revised");
            postsRef.current?.scrollIntoView({ block: "start" });
          }}
          onSeen={() => pick(null)}
        />
      )}

      {control && compared && (
        <TenderControl
          tenderId={tenderId}
          plans={control.plans}
          control={compared}
          quantities={new Map(parsed.map((p) => [p.line.id, p.quantityMilli]))}
          onTake={(rows) => {
            for (const row of rows) change(row.id, "quantity", formatQuantity(row.quantityMilli));
          }}
          project={control.project}
          company={control.company}
          lots={editable ? lots.map((l) => ({ key: l.lot, name: l.name })) : null}
        />
      )}

      {(plansSlot || written) && (
        <div
          className={plansSlot && written ? "grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4" : ""}
        >
          {plansSlot}
          {written && (
            <TenderCctpBar
              tenderId={tenderId}
              artisanId={written.artisanId}
              documents={written.documents}
              cctp={cctp}
              posts={totals.posts}
              onOpen={setCctpView}
            />
          )}
        </div>
      )}

      <form
        action={(formData) => {
          setDirty(false);
          formAction(formData);
        }}
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="tenderId" value={tenderId} />
        <input type="hidden" name="lines" value={payload} />
        <div
          className={
            showLots
              ? "grid items-start gap-4 xl:grid-cols-[14.5rem_minmax(0,1fr)]"
              : "flex flex-col"
          }
        >
          {showLots && (
            <nav aria-label={sh.lotsLabel} className="flex min-w-0 flex-col gap-2">
              <span className="hidden px-1 text-[0.9375rem] font-semibold xl:block">
                {sh.lotsLabel}
              </span>
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 xl:mx-0 xl:flex-col xl:overflow-visible xl:px-0 xl:pb-0">
                <LotButton
                  active={lot === null}
                  onClick={() => setLot(null)}
                  name={sh.allLots}
                  priced={totals.priced}
                  posts={totals.posts}
                />
                {lots.map((l) => (
                  <LotButton
                    key={l.lot}
                    active={lot === l.lot}
                    onClick={() => setLot(l.lot)}
                    name={l.name || "—"}
                    priced={l.priced}
                    posts={l.posts}
                  />
                ))}
              </div>
            </nav>
          )}

          <div
            ref={postsRef}
            className="min-w-0 scroll-mt-20 overflow-hidden rounded-[1.375rem] border border-border bg-surface shadow-card lg:scroll-mt-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5">
              <p className="text-[0.97rem] font-semibold">
                {current ? current.name || "—" : sh.allLots}{" "}
                <span className="font-medium text-muted-foreground">
                  · {sh.lotPosts(current ? current.posts : totals.posts)}
                </span>
              </p>
              <span role="group" aria-label={sh.filtersLabel} className="flex flex-wrap gap-1.5">
                <Pill active={filter === null} onClick={() => pick(null)}>
                  {sh.all}
                </Pill>
                {(revised > 0 || filter?.kind === "revised") && (
                  <Pill
                    active={filter?.kind === "revised"}
                    onClick={() => pick("revised")}
                    count={revised}
                    color={ORANGE}
                    bg="#fff7ed"
                  >
                    {t.version.filter}
                  </Pill>
                )}
                <Pill
                  active={filter?.kind === "toPrice"}
                  onClick={() => pick("toPrice")}
                  count={totals.toPrice}
                  color="#b45309"
                  bg="var(--color-warning-soft)"
                >
                  {sh.toPrice}
                </Pill>
                {(showGaps || filter?.kind === "gaps") && (
                  <Pill
                    active={filter?.kind === "gaps"}
                    onClick={() => pick("gaps")}
                    count={gaps.changed}
                    color={ORANGE}
                    bg="#fff7ed"
                  >
                    {sh.gaps}
                  </Pill>
                )}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm max-md:block md:min-w-[44rem]">
                <caption className="sr-only">{t.table.label}</caption>
                <thead className="max-md:hidden border-b border-border text-xs tracking-[0.04em] text-muted-foreground uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      {t.table.code}
                    </th>
                    <th scope="col" className="px-2 py-3 font-semibold">
                      {t.table.designation}
                    </th>
                    <th scope="col" className="px-2 py-3 font-semibold">
                      {t.table.unit}
                    </th>
                    {!fromPlan && (
                      <th scope="col" className="px-2 py-3 text-right font-semibold">
                        {t.table.architectQuantity}
                      </th>
                    )}
                    <th scope="col" className="px-2 py-3 text-right font-semibold">
                      {t.table.quantity}
                    </th>
                    <th scope="col" className="px-2 py-3 text-right font-semibold">
                      {t.table.unitPrice}
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">
                      {t.table.total}
                    </th>
                  </tr>
                </thead>
                <tbody className="max-md:block">
                  {rows.map((row) => {
                    const { line, quantityMilli, unitPriceHtCents } = row;
                    if (line.kind === "titre") {
                      return (
                        <tr
                          key={line.id}
                          className="border-t border-border bg-background max-md:block"
                        >
                          <th
                            scope="colgroup"
                            colSpan={fromPlan ? 6 : 7}
                            className="max-md:block px-4 py-2.5 text-left font-semibold"
                          >
                            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              {[line.code, line.designation].filter(Boolean).join(" ")}
                              {optional.has(line.id) && (
                                <StatusBadge tone="primary">{t.options.badge}</StatusBadge>
                              )}
                            </span>
                          </th>
                        </tr>
                      );
                    }
                    const d = drafts[line.id]!;
                    const changed =
                      quantityMilli !== null &&
                      line.architect_quantity_milli !== null &&
                      quantityMilli !== line.architect_quantity_milli;
                    const total =
                      quantityMilli !== null && unitPriceHtCents !== null
                        ? lineTotalHtCents(quantityMilli, unitPriceHtCents)
                        : null;
                    const measured = !!line.quantity_marks && quantityMilli === line.quantity_milli;
                    const origin = fromPlan ? originOf(row) : measured ? "trace" : null;
                    const measure = measures && waysOf(line).length > 0;
                    const offer = offers.get(line.id);
                    return (
                      <tr
                        key={line.id}
                        className={`border-t border-border align-top ${ROW} ${changed ? "bg-[#fff7ed]" : ""}`}
                      >
                        <td className="px-4 py-3 text-muted-foreground tabular-nums max-md:hidden">
                          {line.code}
                        </td>
                        <td className="px-2 py-3 max-md:col-span-3 max-md:p-0">
                          {line.code && (
                            <span
                              aria-hidden="true"
                              className="mr-2 text-muted-foreground tabular-nums md:hidden"
                            >
                              {line.code}
                            </span>
                          )}
                          <span className="font-medium max-md:font-semibold">
                            {line.designation}
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5 empty:hidden">
                            <TenderRevision
                              line={line}
                              quantityMilli={quantityMilli}
                              onTake={(own) => change(line.id, "quantity", formatQuantity(own))}
                            />
                            {/* Sous un titre en option, son étiquette suffit. */}
                            {alone.has(line.id) && (
                              <StatusBadge tone="primary">{t.options.badge}</StatusBadge>
                            )}
                            <TenderPriceBadge line={line} unitPriceHtCents={unitPriceHtCents} />
                            {origin && (
                              <StatusBadge tone={QUANTITY_TONES[origin]}>
                                {t.plan.quantitySource[origin]}
                              </StatusBadge>
                            )}
                            {/* Mesuré par l'artisan : sa quantité est décidée. */}
                            {offer && !measured && (
                              <PlanQuantity
                                offer={offer}
                                post={line.designation}
                                taken={quantityMilli === offer.quantityMilli}
                                onTake={() =>
                                  change(line.id, "quantity", formatQuantity(offer.quantityMilli))
                                }
                              />
                            )}
                            {line.added && editable && (
                              <TenderAddedPost
                                tenderId={tenderId}
                                lineId={line.id}
                                name={line.designation}
                              />
                            )}
                          </span>
                          <div className="flex flex-wrap items-start gap-x-4">
                            <CctpLink
                              post={line}
                              match={cctp.matches.get(line.id)}
                              onOpen={setCctpView}
                            />
                            <TenderLineDetail
                              line={line}
                              unitPriceHtCents={unitPriceHtCents}
                              quantity={fromPlan || measured}
                              onFind={example ? undefined : setFinding}
                            />
                            {!example && d.price.trim() === "" && (
                              <FindPrice post={line} onOpen={setFinding} />
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-3 text-muted-foreground max-md:hidden">
                          {line.unit_label}
                        </td>
                        {!fromPlan && (
                          <td className="px-2 py-3 text-right text-muted-foreground tabular-nums max-md:hidden">
                            {line.architect_quantity_milli === null
                              ? "—"
                              : formatQuantity(line.architect_quantity_milli)}
                          </td>
                        )}
                        <td className="px-2 py-2 text-right max-md:p-0">
                          <span aria-hidden="true" className={CAPTION}>
                            {line.architect_quantity_milli === null || fromPlan
                              ? (line.unit_label ?? t.table.quantity)
                              : t.table.architectShort(
                                  formatQuantity(line.architect_quantity_milli),
                                  line.unit_label ?? "",
                                )}
                          </span>
                          <span className="relative inline-block max-md:block">
                            {measure && (
                              <MeasureButton
                                post={line}
                                measured={measured}
                                onOpen={setMeasuring}
                              />
                            )}
                            <input
                              inputMode="decimal"
                              aria-label={t.table.quantityOf(line.designation)}
                              value={d.quantity}
                              onChange={(e) => change(line.id, "quantity", e.target.value)}
                              aria-invalid={
                                d.quantity.trim() !== "" && quantityMilli === null
                                  ? true
                                  : undefined
                              }
                              className={`${inputClasses} !min-h-10 text-right tabular-nums max-md:!w-full ${
                                measure ? "!w-32 !pl-10" : "!w-24"
                              } ${
                                changed
                                  ? "!border-[1.5px] !border-[#f97316] font-bold text-[#c2410c]"
                                  : ""
                              }`}
                            />
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right max-md:p-0">
                          <span aria-hidden="true" className={CAPTION}>
                            {t.table.priceShort}
                          </span>
                          <input
                            inputMode="decimal"
                            aria-label={t.table.priceOf(line.designation)}
                            placeholder={t.source.none}
                            value={d.price}
                            onChange={(e) => change(line.id, "price", e.target.value)}
                            aria-invalid={
                              d.price.trim() !== "" && unitPriceHtCents === null ? true : undefined
                            }
                            className={`${inputClasses} !min-h-10 !w-28 text-right tabular-nums max-md:!w-full ${
                              d.price.trim() === ""
                                ? "!border-[1.5px] !border-dashed !border-[#b45309]"
                                : ""
                            }`}
                          />
                        </td>
                        <td
                          className={`px-4 py-3 text-right whitespace-nowrap tabular-nums max-md:flex ${optional.has(line.id) ? "text-muted-foreground" : "font-semibold"} max-md:min-h-10 max-md:min-w-20 max-md:items-center max-md:justify-end max-md:p-0`}
                        >
                          {total === null ? "—" : money(total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {rows.length === 0 && (
                <p className="px-4 py-6 text-sm text-muted-foreground">{sh.none}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-t border-border bg-background px-4 py-2.5 text-sm">
              {editable && (
                <TenderAddPost
                  tenderId={tenderId}
                  lots={lots.map((l) => ({ key: l.lot, name: l.name }))}
                  lot={lot}
                />
              )}
              {optionable && !example && (
                <button
                  type="button"
                  onClick={() => setChoosing(true)}
                  className={`inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary-strong ${focusRing}`}
                >
                  <ListChecks aria-hidden="true" className="size-4" />
                  {t.options.open}
                  {totals.options > 0 && ` (${totals.options})`}
                </button>
              )}
              {/* Dossier fait depuis des plans : un ouvrage oublié s'ajoute au relevé. */}
              {fromPlan && !example && (
                <Link
                  href={place.tenderHref(tenderId, "ouvrages")}
                  className="inline-flex items-center gap-1.5 py-1 font-semibold text-primary-strong"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  {t.plan.works.add}
                </Link>
              )}
              {measures && (
                <p className="flex items-center gap-1.5 py-1 text-muted-foreground">
                  <Ruler aria-hidden="true" className="size-4" />
                  {t.lineMeasure.legend}
                </p>
              )}
              {subtotal !== null && (
                <p className="flex gap-2.5 py-1">
                  {sh.subtotal} <b className="tabular-nums">{money(subtotal)}</b>
                </p>
              )}
              {/* La TVA de l'offre et le total TTC se lisent ensemble, avant de rendre (F-395). */}
              <span className="flex flex-wrap items-center gap-x-6 gap-y-1.5 md:ml-auto">
                <label className="flex items-center gap-2 text-sm font-semibold whitespace-nowrap">
                  {t.vat}
                  <select
                    name="vat"
                    value={vat}
                    onChange={(e) => {
                      setVat(Number(e.target.value));
                      setDirty(true);
                    }}
                    className={`${inputClasses} !min-h-9 !w-auto !py-1`}
                  >
                    {vatOptions.map((rate) => (
                      <option key={rate} value={rate}>
                        {t.vatOptions[rate]}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="font-semibold whitespace-nowrap tabular-nums">
                  {t.figures.totalTtc(money(totals.totalTtcCents))}
                </span>
              </span>
            </div>
          </div>
        </div>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.success && !dirty && <Alert tone="success">{state.success}</Alert>}

        {/* Barre du bas toujours visible (lot 103) : total, ce qui manque, enregistrer et rendre. Sur
            téléphone, un geste à la fois : enregistrer s'il le faut, sinon rendre. */}
        <div
          data-dock=""
          className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-[1.25rem] bg-ink px-5 py-3.5 text-surface max-md:px-4 max-md:py-2.5 md:flex-wrap shadow-[0_20px_40px_-20px_rgb(17_23_40/0.7)]"
        >
          <span className="flex flex-wrap items-baseline gap-x-4 max-md:min-w-0 max-md:flex-col md:gap-y-1">
            <b className="font-display text-[1.375rem] font-extrabold whitespace-nowrap tabular-nums max-md:text-lg">
              {sh.totalHt(money(totals.totalHtCents))}
            </b>
            <span
              className={`flex flex-col text-sm max-md:text-xs ${dirty ? "max-md:hidden" : ""}`}
            >
              <span className="opacity-75">
                {sh.missing(totals.toPrice, fromPlan ? 0 : gaps.changed)}
              </span>
              {totals.options > 0 && <span>{t.options.amount(money(totals.optionsHtCents))}</span>}
            </span>
            {dirty && (
              <span className="text-sm font-semibold text-[#fdba74] max-md:text-xs">
                {t.unsaved}
              </span>
            )}
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              variant="secondary"
              disabled={pending || invalid || example}
              block={false}
              className={dirty ? "" : "max-md:hidden"}
            >
              {t.save}
            </Button>
            <a
              href="#rendre"
              className={`${buttonClasses({ block: false })} gap-2 whitespace-nowrap max-md:!px-4 ${dirty ? "max-md:hidden" : ""}`}
            >
              <Send aria-hidden="true" className="size-4" />
              {t.board.handIn}
            </a>
          </span>
        </div>
      </form>

      {!example && (
        <TenderPriceFinder
          post={finding}
          trades={trades[lines.findIndex((l) => l.id === finding?.id)] ?? NO_TRADES}
          onClose={() => setFinding(null)}
          onPrice={(post, cents) => {
            change(post.id, "price", formatEurosInput(cents));
            setFinding(null);
          }}
        />
      )}
      {measures && (
        <Suspense>
          <LineMeasureDialog
            post={measuring}
            posts={lines}
            planTenderId={planTenderId}
            onClose={() => setMeasuring(null)}
            onSaved={(post, quantityMilli) => {
              // Une saisie en cours laisse la place à la mesure ; le prix tapé reste.
              if (edits[post.id]) {
                change(
                  post.id,
                  "quantity",
                  quantityMilli === null ? "" : formatQuantity(quantityMilli),
                );
              }
              setMeasuring(null);
            }}
          />
        </Suspense>
      )}
      {version && (
        <TenderVersionDrawer
          tenderId={tenderId}
          artisanId={version.artisanId}
          before={pricedLines}
          vatRateBp={vat}
          onReplaced={() => {
            setEdits({});
            setDirty(false);
            setLot(null);
            setFilter(null);
          }}
        />
      )}

      {written && (
        <CctpDrawer
          tenderId={tenderId}
          artisanId={written.artisanId}
          documents={written.documents}
          cctp={cctp}
          view={cctpView}
          onView={setCctpView}
        />
      )}

      <Drawer
        side
        open={choosing}
        onClose={() => setChoosing(false)}
        title={t.options.title}
        backLabel={t.options.close}
      >
        {choosing && (
          <Suspense
            fallback={
              <p role="status" className="text-sm text-muted-foreground">
                {t.memo.loading}
              </p>
            }
          >
            <TenderOptions
              tenderId={tenderId}
              rows={optionRows()}
              onSaved={() => setChoosing(false)}
            />
          </Suspense>
        )}
      </Drawer>

      <Drawer
        side
        open={memo}
        onClose={() => setMemo(false)}
        title={t.memo.title}
        backLabel={t.memo.close}
      >
        {/* Monté à l'ouverture, avec son code : la page n'en porte pas le poids. */}
        {memo && (
          <Suspense
            fallback={
              <p role="status" className="text-sm text-muted-foreground">
                {t.memo.loading}
              </p>
            }
          >
            <TenderMemo
              tenderId={tenderId}
              cctp={{
                articles: cctp.found.map((f) => f.article),
                articleOf: (lineId) => {
                  const match = cctp.matches.get(lineId);
                  return match && { article: match.article, page: pageOf(match) };
                },
              }}
            />
          </Suspense>
        )}
      </Drawer>

      <Card id="rendre" className="flex scroll-mt-20 lg:scroll-mt-6 flex-col gap-4">
        <CardTitle
          title={fromPlan ? t.plan.check.title : t.exportTitle}
          description={dirty ? t.saveFirst : undefined}
        />
        {toCheck.length > 0 && (
          <ul className="flex flex-col gap-1.5 text-sm">
            {toCheck.map((x) => (
              <li key={x} className="flex items-start gap-2">
                <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
                {x}
              </li>
            ))}
          </ul>
        )}
        {checkSlot}
        {exportLocked && <p className="text-sm text-muted-foreground">{t.plan.check.locked}</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {sourceKind && (
            <a
              href={`${base}/excel`}
              aria-disabled={dirty || exportLocked || example || undefined}
              className="flex items-start gap-3 rounded-input border border-border p-4 hover:border-primary/40 aria-disabled:pointer-events-none aria-disabled:opacity-50"
            >
              <FileSpreadsheet
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-primary-strong"
              />
              <span className="flex flex-1 flex-col gap-1">
                <span className="font-semibold">
                  {fromPlan
                    ? t.plan.excel
                    : sourceKind === "pdf"
                      ? t.exportExcelMenao
                      : t.exportExcel}
                </span>
                <span className="text-sm text-muted-foreground">
                  {fromPlan
                    ? t.plan.excelHint
                    : sourceKind === "pdf"
                      ? t.exportExcelMenaoHint
                      : t.exportExcelHint}
                  {lines.some((l) => l.added) && ` ${t.exportExcelAdded}`}
                </span>
              </span>
              <Download aria-label={t.download} className="size-4 shrink-0" />
            </a>
          )}
          <a
            href={`${base}/pdf`}
            target="_blank"
            rel="noreferrer"
            aria-disabled={dirty || exportLocked || example || undefined}
            className="flex items-start gap-3 rounded-input border border-border p-4 hover:border-primary/40 aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            <FileText aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-strong" />
            <span className="flex flex-1 flex-col gap-1">
              <span className="font-semibold">{t.exportPdf}</span>
              <span className="text-sm text-muted-foreground">{t.exportPdfHint}</span>
            </span>
            <Download aria-label={t.download} className="size-4 shrink-0" />
          </a>
        </div>
        <div className={next ? "grid gap-3 md:grid-cols-2" : "contents"}>
          <button
            type="button"
            onClick={() => setMemo(true)}
            disabled={dirty || exportLocked || example}
            className={`flex items-start gap-3 rounded-input border border-border p-4 text-left hover:border-primary/40 disabled:pointer-events-none disabled:opacity-50 ${focusRing}`}
          >
            <NotebookPen
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-primary-strong"
            />
            <span className="flex flex-1 flex-col gap-1">
              <span className="font-semibold">{t.memo.tile}</span>
              <span className="text-sm text-muted-foreground">{t.memo.tileHint}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          </button>
          {next && (
            <QuoteTile
              chantierId={next.chantierId}
              disabled={dirty || exportLocked}
              onQuote={() => setQuoting(true)}
            />
          )}
        </div>
        {hasSheet && <PlanSheetButton tenderId={tenderId} />}
        {!example && !dirty && lines.some((l) => l.unit_price_ht_cents !== null) && (
          <PurchaseListRow
            href={`${base}/fournitures`}
            className="rounded-input border border-border bg-surface px-4 py-3 text-sm font-semibold"
          />
        )}
        <p className="text-sm text-muted-foreground">
          {fromPlan ? t.plan.check.stillOpen : t.responsibility}
        </p>
        {next && !exportLocked && (
          <TenderFollowUp
            tenderId={tenderId}
            status={next.status}
            onWon={() => {
              if (!dirty && !next.chantierId) setQuoting(true);
            }}
          />
        )}
      </Card>
      {next && quoting && (
        <Suspense>
          <NewQuoteDrawer
            tender={{ id: tenderId, name: next.name }}
            onClose={() => setQuoting(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

/** Un repère du bandeau : visuel facultatif, libellé, valeur en grand et précision. */
function Figure({
  visual,
  label,
  value,
  hint,
  color,
  className = "",
}: {
  visual?: ReactNode;
  label: string;
  value: string;
  hint: string;
  color?: string;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center gap-3 bg-surface px-3.5 py-3 sm:px-[1.125rem] sm:py-3.5 ${className}`}
    >
      {visual && <span className="max-sm:hidden">{visual}</span>}
      <dl className="flex min-w-0 flex-col gap-0.5">
        <dt className="text-[0.78rem] font-semibold text-label">{label}</dt>
        <dd
          className="font-display text-xl leading-tight font-extrabold tabular-nums sm:text-2xl"
          style={color ? { color } : undefined}
        >
          {value}
        </dd>
        <dd className="text-[0.78rem] text-muted-foreground">{hint}</dd>
      </dl>
    </div>
  );
}

function LotButton({
  active,
  onClick,
  name,
  priced,
  posts,
}: {
  active: boolean;
  onClick: () => void;
  name: string;
  priced: number;
  posts: number;
}) {
  const done = posts > 0 && priced === posts;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex min-w-44 shrink-0 flex-col gap-1.5 rounded-2xl border border-border px-3.5 py-3 text-left transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none xl:min-w-0 ${
        active ? "bg-ink text-surface" : "bg-surface hover:bg-background"
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <b className="truncate text-sm">{name}</b>
        {done && <Check aria-hidden="true" className="size-4 shrink-0" strokeWidth={3} />}
      </span>
      <span className={`text-[0.78rem] ${active ? "opacity-70" : "text-muted-foreground"}`}>
        {sh.lotPriced(priced, posts)}
      </span>
      <span
        className={`block h-[5px] overflow-hidden rounded-pill ${active ? "bg-white/25" : "bg-background"}`}
      >
        <span
          className="block h-full rounded-pill"
          style={{
            width: `${posts > 0 ? Math.round((100 * priced) / posts) : 0}%`,
            backgroundColor: done ? "var(--color-success)" : ORANGE,
          }}
        />
      </span>
    </button>
  );
}

function Pill({
  active,
  onClick,
  count,
  color,
  bg,
  children,
}: {
  active: boolean;
  onClick: () => void;
  count?: number;
  color?: string;
  bg?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-pill px-3 text-[0.8125rem] font-semibold whitespace-nowrap focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
        active ? "bg-ink text-surface" : color ? "" : "border border-border bg-surface"
      }`}
      style={!active && color ? { color, backgroundColor: bg } : undefined}
    >
      {children}
      {count !== undefined && <span className="tabular-nums opacity-70">{count}</span>}
    </button>
  );
}
