"use client";

import {
  controlFigures,
  type ControlRow,
  formatQuantity,
  type PlanControl,
  type PlanControlInput,
} from "@menao/core";
import { Check, ChevronDown, CircleAlert, CircleCheck, Mail, Ruler, Upload } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useActionState, useState, useSyncExternalStore } from "react";
import { CopySnippet } from "@/components/copy-snippet";
import { TenderAddPost } from "@/components/pro/tender-add-post";
import { PlanTenderForm, type TradeOption } from "@/components/pro/tender-new-form";
import { pieceButton, pieceLabel, TenderPiece } from "@/components/pro/tender-piece";
import { useTenderPlace } from "@/components/pro/tender-place";
import { Alert, Button, StatusBadge, buttonClasses, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { linkTenderPlans } from "@/lib/artisan/tender-actions";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { zipFor } from "@/lib/upload/tender-zip";

const t = fr.pro.tenders;
const c = t.control;
const ORANGE = "#c2410c";
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
/** Mesures à regarder de près : pièce sans mesure, photo, échelle, groupe de symboles douteux. */
const DOUBTFUL = new Set(["partiel", "photo", "estime", "compte_verif"]);

const measure = (milli: number, unit: ControlRow["unit"]) =>
  [formatQuantity(milli), c.units[unit]].filter(Boolean).join(" ");
const signed = (milli: number, unit: ControlRow["unit"]) =>
  `${milli > 0 ? "+" : "−"}${measure(Math.abs(milli), unit)}`;
const name = (row: ControlRow) => c.kinds[row.kind] ?? row.kind;

/** Adresse finissant par « #controle » : on arrive de la comparaison, son détail est ouvert. */
const watchHash = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

/** Ce que les plans mesurent pour un poste, à prendre sur sa ligne. */
export type PlanOffer = { quantityMilli: number; text: string };
/** Postes dont la quantité manque au DPGF ou s'écarte des plans. */
export const planOffers = (control: PlanControl | null | undefined): Map<string, PlanOffer> =>
  new Map(
    (control?.rows ?? [])
      .filter((row) => row.status !== "ok")
      .flatMap((row) =>
        row.takes.map((x): [string, PlanOffer] => [
          x.id,
          {
            quantityMilli: x.quantityMilli,
            text: `${DOUBTFUL.has(row.source) ? "≈ " : ""}${measure(x.quantityMilli, row.unit)}`,
          },
        ]),
      ),
  );

/** Sur la ligne d'un poste (F-395) : la quantité des plans, prise d'un toucher. */
export function PlanQuantity({
  offer,
  post,
  taken,
  onTake,
}: {
  offer: PlanOffer;
  post: string;
  taken: boolean;
  onTake: () => void;
}) {
  if (taken)
    return (
      <span className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-success">
        <Check aria-hidden="true" className="size-3.5" />
        {c.onPlans(offer.text)}
      </span>
    );
  return (
    <button
      type="button"
      onClick={onTake}
      aria-label={c.takeFor(offer.text, post)}
      className="inline-flex min-h-8 flex-wrap items-center gap-x-1.5 rounded-[1rem] border border-[#fed7aa] bg-[#fff7ed] px-3 py-1 text-left text-[0.8125rem] font-semibold md:max-xl:px-2 md:max-xl:text-xs text-[#c2410c] hover:border-[#c2410c] focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
    >
      <Ruler aria-hidden="true" className="size-3.5 md:max-xl:hidden" />
      <span className="whitespace-nowrap">{c.onPlans(offer.text)}</span>
      <span aria-hidden="true" className="underline underline-offset-2">
        {c.takeShort}
      </span>
    </button>
  );
}

/** Plans reliés au DPGF : ce qu'ils mesurent, et leur dossier. */
export type ControlPlans = Omit<PlanControlInput, "lines"> & {
  id: string;
  /** Au moins une pièce, un élément compté ou un symbole lus sur les plans. */
  read: boolean;
};

/**
 * DPGF de l'architecte contrôlé sur ses plans (F-387, ADR 0556) : les quantités trop faibles
 * d'abord, avec leur coût aux prix de l'artisan, puis les cases vides que MENAO sait remplir. Rien
 * ne change sans un clic, et la question à l'architecte est prête à envoyer. Le résumé suffit pour
 * chiffrer (F-395) : chaque poste porte sa quantité, le détail s'ouvre d'un clic.
 */
export function TenderControl({
  tenderId,
  plans,
  control,
  quantities,
  onTake,
  project,
  company,
  lots = null,
}: {
  tenderId: string;
  plans: ControlPlans;
  control: PlanControl;
  /** Quantité retenue à l'écran pour chaque poste. */
  quantities: ReadonlyMap<string, number | null>;
  onTake: (rows: { id: string; quantityMilli: number }[]) => void;
  project: string;
  company: string;
  /** Lots du DPGF, quand un ouvrage oublié peut s'y ajouter (F-388). */
  lots?: { key: string; name: string }[] | null;
}) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const arrived = useSyncExternalStore(
    watchHash,
    () => window.location.hash === "#controle",
    () => false,
  );
  const opened = choice ?? arrived;
  const [unlinkState, unlink, unlinking] = useActionState(
    reachAction(linkTenderPlans),
    initialFormState,
  );
  const figures = controlFigures(control);
  const { example, tenderHref } = useTenderPlace();
  const ok = control.rows.filter((r) => r.status === "ok");
  const order = { manque: 0, vide: 1, absent: 2, trop: 3, ok: 4 } as const;
  const open = control.rows
    .filter((r) => r.status !== "ok")
    .sort(
      (a, b) => order[a.status] - order[b.status] || (b.valueHtCents ?? 0) - (a.valueHtCents ?? 0),
    );
  const taken = (row: ControlRow) =>
    row.takes.length > 0 && row.takes.every((x) => quantities.get(x.id) === x.quantityMilli);
  const fillable = open.flatMap((r) => (r.status === "vide" && !taken(r) ? r.takes : []));
  const short = open.filter((r) => r.status === "manque").length;
  const absent = open.filter((r) => r.status === "absent");
  const posts = open.filter((r) => r.status !== "absent");
  const headline = [
    short > 0 ? c.missing(short) : null,
    figures.empty > 0 ? c.empty(figures.empty) : null,
    absent.length > 0 ? c.absent(absent.length) : null,
    figures.over > 0 ? c.over(figures.over) : null,
  ].filter((x): x is string => x !== null);

  const band = figures.missingHtCents > 0 || fillable.length > 0;
  const toggle = control.rows.length > 0 && (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      block={false}
      aria-expanded={opened}
      aria-controls="controle-detail"
      onClick={() => setChoice(!opened)}
    >
      {opened ? c.close : c.see}
      <ChevronDown
        aria-hidden="true"
        className={`size-4 transition-transform ${opened ? "rotate-180" : ""}`}
      />
    </Button>
  );

  return (
    <section
      id="controle"
      aria-labelledby="controle-titre"
      className="scroll-mt-20 lg:scroll-mt-6 overflow-hidden rounded-[1.375rem] border border-border bg-surface shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
        <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-strong"
          >
            <Ruler className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 id="controle-titre" className="text-lg leading-tight font-semibold">
              {c.title}
            </h2>
            {plans.read && control.rows.length > 0 && (
              <p className="text-sm text-label">{headline.join(" · ") || c.allGood}</p>
            )}
          </div>
        </div>
        {!band && toggle}
      </div>

      {!plans.read ||
      (control.rows.length === 0 && !control.floorsToChoose && !control.buildingToDraw) ? (
        <p className="border-t border-border px-5 py-4 text-sm text-label">
          {plans.read ? c.nothing : c.notRead}
        </p>
      ) : null}

      {band && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#fed7aa] bg-[#fff7ed] px-5 py-3.5">
          <b className="font-display text-xl tabular-nums max-sm:text-lg" style={{ color: ORANGE }}>
            {figures.missingHtCents > 0
              ? c.amount(euros.format(Math.round(figures.missingHtCents / 100)))
              : c.empty(fillable.length)}
          </b>
          <span className="flex flex-wrap items-center gap-2">
            {fillable.length > 0 && (
              <Button type="button" size="sm" block={false} onClick={() => onTake(fillable)}>
                {c.takeAll(fillable.length)}
              </Button>
            )}
            {toggle}
          </span>
        </div>
      )}

      {(
        [
          [control.floorsToChoose, c.floors, "revetements", c.floorsLink],
          [control.buildingToDraw, c.building, "batiment", c.buildingLink],
        ] as const
      ).map(
        ([shown, text, step, link]) =>
          shown && (
            <p
              key={step}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-5 py-3.5 text-sm"
            >
              <span>{text}</span>
              <Link
                href={tenderHref(plans.id, step)}
                className="font-semibold text-primary-strong underline-offset-2 hover:underline"
              >
                {link}
              </Link>
            </p>
          ),
      )}

      <div id="controle-detail" hidden={control.rows.length > 0 && !opened}>
        {posts.length > 0 && (
          <>
            <div
              aria-hidden="true"
              className="hidden grid-cols-[minmax(0,1fr)_4.5rem_5rem_5rem_10.5rem] xl:grid-cols-[minmax(0,1fr)_7rem_8.5rem_7.5rem_11rem] gap-4 border-t border-border bg-background px-5 py-2.5 text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase md:grid"
            >
              <span>{c.columns.work}</span>
              <span className="text-right">{c.columns.dpgf}</span>
              <span className="text-right">{c.columns.plans}</span>
              <span className="text-right">{c.columns.gap}</span>
              <span />
            </div>
            <ul>
              {posts.map((row) => (
                <Row key={row.kind} row={row} taken={taken(row)} onTake={() => onTake(row.takes)} />
              ))}
            </ul>
          </>
        )}

        {absent.length > 0 && (
          <details className="group border-t border-border">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <CircleAlert
                aria-hidden="true"
                className="size-4 shrink-0"
                style={{ color: ORANGE }}
              />
              <span className="shrink-0">{c.absent(absent.length)}</span>
              <span className="truncate font-normal text-muted-foreground group-open:invisible">
                {absent.map(name).join(", ")}
              </span>
              <ChevronDown
                aria-hidden="true"
                className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
              />
            </summary>
            <ul>
              {absent.map((row) => (
                <Row
                  key={row.kind}
                  row={row}
                  action={
                    lots && (
                      <TenderAddPost
                        tenderId={tenderId}
                        lots={lots}
                        lot={null}
                        found={{
                          designation: name(row),
                          quantity: formatQuantity(row.planMilli),
                          unit: row.unit,
                        }}
                      />
                    )
                  }
                />
              ))}
            </ul>
          </details>
        )}

        {ok.length > 0 && (
          <details className="group border-t border-border">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <CircleCheck aria-hidden="true" className="size-4 text-success" />
              {c.okTitle(ok.length)}
              <ChevronDown
                aria-hidden="true"
                className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-180"
              />
            </summary>
            <ul className="border-t border-border">
              {ok.map((row) => (
                <li
                  key={row.kind}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-border px-5 py-2.5 text-sm last:border-b-0"
                >
                  <span className="font-medium">{name(row)}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {c.columns.dpgf} {measure(row.dpgfMilli ?? 0, row.unit)} · {c.columns.plans}{" "}
                    {measure(row.planMilli, row.unit)}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}

        {open.some((r) => r.status !== "vide") && (
          <AskArchitect rows={open} project={project} company={company} />
        )}

        {plans.read && control.unchecked > 0 && control.rows.length > 0 && (
          <p className="border-t border-border bg-background px-5 py-3 text-sm text-muted-foreground">
            {c.unchecked(control.unchecked)}
          </p>
        )}
        <form
          action={unlink}
          className="flex flex-wrap items-center gap-x-5 border-t border-border px-5 py-2.5 text-[0.8125rem] font-semibold"
        >
          <input type="hidden" name="tenderId" value={tenderId} />
          <Link
            href={tenderHref(plans.id)}
            className="inline-flex min-h-9 items-center text-primary-strong underline-offset-2 hover:underline"
          >
            {c.openPlans}
          </Link>
          {!example && (
            <button
              type="submit"
              disabled={unlinking}
              className="min-h-9 text-muted-foreground hover:text-foreground"
            >
              {c.unlink}
            </button>
          )}
          {unlinkState.error && <Alert tone="error">{unlinkState.error}</Alert>}
        </form>
      </div>
    </section>
  );
}

function Row({
  row,
  taken = false,
  onTake,
  action,
}: {
  row: ControlRow;
  taken?: boolean;
  onTake?: () => void;
  /** À la place de « Prendre » : l'ouvrage n'a pas de ligne au DPGF. */
  action?: ReactNode;
}) {
  const codes = row.lines.map((l) => l.code).filter((x): x is string => !!x);
  const tone = row.status === "trop" ? undefined : ORANGE;
  const figure = "flex flex-col md:items-end";
  const small = "text-xs text-muted-foreground md:hidden";
  return (
    <li className="grid grid-cols-3 gap-x-4 gap-y-2.5 border-t border-border px-5 py-3.5 text-sm md:grid-cols-[minmax(0,1fr)_4.5rem_5rem_5rem_10.5rem] xl:grid-cols-[minmax(0,1fr)_7rem_8.5rem_7.5rem_11rem] md:items-center">
      <div className="col-span-3 flex min-w-0 flex-col gap-0.5 md:col-span-1">
        <span className="text-[0.95rem] font-semibold">{name(row)}</span>
        {row.lines.length > 0 && (
          <span className="text-xs text-muted-foreground">{c.posts(codes, row.lines.length)}</span>
        )}
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer py-0.5 font-semibold text-primary-strong">
            {c.detail}
          </summary>
          <dl className="mt-1 flex max-w-2xl flex-col gap-1.5 leading-relaxed">
            <Detail label={c.detailPlans} text={row.detail} />
            {row.lines.length > 0 && (
              <Detail label={c.detailDpgf} text={lineList(row.lines, row)} />
            )}
            {row.apart.length > 0 && (
              <Detail label={c.detailApart} text={lineList(row.apart, row)} />
            )}
            {row.outside.length > 0 && (
              <Detail label={c.detailOutside} text={row.outside.join(", ")} />
            )}
          </dl>
        </details>
      </div>
      <span className={figure}>
        <span className={small}>{c.columns.dpgf}</span>
        <span className="tabular-nums">
          {row.dpgfMilli !== null
            ? measure(row.dpgfMilli, row.unit)
            : row.status === "absent"
              ? c.noLine
              : c.blank}
        </span>
      </span>
      <span className={figure}>
        <span className={small}>{c.columns.plans}</span>
        <b className="tabular-nums">{measure(row.planMilli, row.unit)}</b>
        {DOUBTFUL.has(row.source) && (
          <span className="mt-0.5">
            <StatusBadge tone="warning">{t.plan.quantitySource[row.source]}</StatusBadge>
          </span>
        )}
      </span>
      <span className={figure}>
        <span className={small}>{c.columns.gap}</span>
        {row.status === "vide" ? (
          <span>—</span>
        ) : (
          <b className="tabular-nums" style={{ color: tone }}>
            {signed(row.gapMilli, row.unit)}
          </b>
        )}
        {row.valueHtCents !== null && row.valueHtCents > 0 && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {euros.format(Math.round(row.valueHtCents / 100))}
          </span>
        )}
      </span>
      <span className="col-span-3 flex md:col-span-1 md:justify-end">
        {taken ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-success">
            <Check aria-hidden="true" className="size-4" />
            {c.taken}
          </span>
        ) : row.takes.length > 0 ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            block={false}
            onClick={onTake}
            className={`md:max-xl:px-3 ${row.takes.length > 1 ? "" : "whitespace-nowrap"}`}
          >
            {row.takes.length > 1
              ? c.takeSeveral(row.takes.length)
              : row.takes.map((x) =>
                  c.take(
                    measure(x.quantityMilli, row.unit),
                    row.lines.length > 1 ? row.lines.find((l) => l.id === x.id)?.code : null,
                  ),
                )}
          </Button>
        ) : row.lines.length > 1 ? (
          <span className="text-xs text-muted-foreground md:text-right">{c.several}</span>
        ) : (
          action
        )}
      </span>
    </li>
  );
}

const lineList = (lines: ControlRow["lines"], row: ControlRow) =>
  lines
    .map(
      (l) =>
        `${[l.code, l.designation].filter(Boolean).join(" ")} : ${
          l.quantityMilli === null ? c.blank.toLowerCase() : measure(l.quantityMilli, row.unit)
        }`,
    )
    .join(" ; ");

function Detail({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <dt className="font-semibold text-foreground">{label}</dt>
      <dd>{text}</dd>
    </div>
  );
}

/** Question à l'architecte : écrite avec les écarts trouvés, envoyée par l'artisan. */
function AskArchitect({
  rows,
  project,
  company,
}: {
  rows: readonly ControlRow[];
  project: string;
  company: string;
}) {
  const text = [
    c.askIntro(project),
    ...rows.flatMap((row) => {
      const plans = measure(row.planMilli, row.unit);
      // Le calcul détaillé seulement s'il reste lisible dans un message.
      const detail = row.detail.length <= 160 ? row.detail : "";
      if (row.status === "absent") return [c.askAbsent(name(row), plans, detail)];
      if (row.dpgfMilli === null) return [];
      return [c.askGap(name(row), measure(row.dpgfMilli, row.unit), plans, detail)];
    }),
    c.askEnd(company),
  ].join("\n");
  return (
    <details className="group border-t border-border">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <Mail aria-hidden="true" className="size-4 text-primary-strong" />
        {c.ask}
        <ChevronDown
          aria-hidden="true"
          className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-3 px-5 pb-5">
        <CopySnippet
          id="question-architecte"
          label={c.askLabel}
          value={text}
          copyLabel={c.askCopy}
          copiedLabel={c.askCopied}
          rows={12}
          prose
        />
        <a
          href={`mailto:?subject=${encodeURIComponent(c.askSubject(project))}&body=${encodeURIComponent(text)}`}
          className={`${buttonClasses({ variant: "secondary", block: false })} self-start`}
        >
          {c.askMail}
        </a>
      </div>
    </details>
  );
}

/** Aucun plan relié : en déposer, ou reprendre un relevé déjà fait. Une ligne, ouverte d'un clic. */
export function TenderPlansInvite({
  artisanId,
  tender,
  trades,
  myTrades,
  readings,
  blankQuantities,
}: {
  artisanId: string;
  tender: { id: string; name: string; client: string | null; due: string | null };
  trades: readonly TradeOption[];
  myTrades: readonly string[];
  /** Relevés de plans déjà faits par l'entreprise. */
  readings: readonly { id: string; name: string }[];
  /** Le DPGF a des quantités vides : les plans servent d'abord à les remplir. */
  blankQuantities: boolean;
}) {
  const [state, link, pending] = useActionState(reachAction(linkTenderPlans), initialFormState);
  // DPGF venu d'un ZIP (F-412) : ses plans sont prêts, sortis du ZIP quand la ligne s'ouvre.
  const [zip] = useState(() => zipFor(tender.id));
  const [opened, setOpened] = useState(false);
  return (
    <details
      id="controle"
      onToggle={(event) => event.currentTarget.open && setOpened(true)}
      className="group scroll-mt-20 lg:scroll-mt-6 rounded-[1.375rem] border border-border bg-surface shadow-card lg:open:col-span-2"
    >
      <summary className="flex h-full cursor-pointer list-none group-open:h-auto items-center justify-between gap-x-6 gap-y-3 px-5 py-4 max-sm:gap-x-3 max-sm:px-4 max-sm:py-3 sm:flex-wrap [&::-webkit-details-marker]:hidden">
        <TenderPiece
          icon={<Ruler className="size-5" />}
          title={
            zip
              ? (blankQuantities ? c.zipEmptyTitle : c.zipTitle)(zip.plans)
              : blankQuantities
                ? c.inviteEmptyTitle
                : c.inviteTitle
          }
        >
          {blankQuantities ? c.inviteEmptyText : c.inviteText}
        </TenderPiece>
        <span
          className={`${buttonClasses({ variant: blankQuantities || zip ? "primary" : "secondary", block: false })} ${pieceButton} group-open:hidden`}
        >
          <Upload aria-hidden="true" className="size-4" />
          <span className={pieceLabel}>{zip ? c.zipAdd : c.add}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="hidden size-5 shrink-0 rotate-180 text-muted-foreground group-open:block"
        />
      </summary>
      <div className="flex flex-col gap-4 px-5 pb-5">
        <PlanTenderForm
          artisanId={artisanId}
          trades={trades}
          myTrades={myTrades}
          dpgf={tender}
          zip={opened ? zip?.file : undefined}
        />
        {readings.length > 0 && (
          <form action={link} className="flex flex-col gap-2 border-t border-border pt-4">
            <input type="hidden" name="tenderId" value={tender.id} />
            <label htmlFor="releve-existant" className="text-sm font-semibold">
              {c.existing}
            </label>
            <div className="flex flex-wrap gap-2">
              <select
                id="releve-existant"
                name="planId"
                required
                defaultValue=""
                className={`${inputClasses} !w-auto max-w-full min-w-60 flex-1 sm:flex-none`}
              >
                <option value="" disabled>
                  {c.choose}
                </option>
                {readings.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="secondary" block={false} disabled={pending}>
                {c.link}
              </Button>
            </div>
            {state.error && <Alert tone="error">{state.error}</Alert>}
          </form>
        )}
      </div>
    </details>
  );
}
