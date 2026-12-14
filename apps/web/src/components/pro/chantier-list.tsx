import {
  CHANTIER_STEPS,
  artisanStage,
  chantierNext,
  chantierStepIndex,
  type ChantierStatus,
} from "@menao/core";
import { STAGE_COLORS } from "@menao/ui-tokens";
import { CalendarDays, ChevronRight, Clock, HardHat } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import { formatDayInline, formatTime } from "@/lib/format";
import { ExampleBadge } from "./examples";
import { STAGE_COUNT, StageBars, StageTag, TradeTile, stageNumber } from "./live/live-kit";
import { SheetChip } from "./sheet";

const t = fr.pro.chantiers;
const l = fr.pro.worklists;

type Tone = "neutral" | "primary" | "success" | "warning" | "danger";

export const chantierTone = (status: ChantierStatus): Tone =>
  status === "annule" || status === "devis_refuse" || status === "cloture"
    ? "neutral"
    : status === "devis_signe"
      ? "warning"
      : status === "rdv_planifie" ||
          status === "demande_envoyee" ||
          status === "devis_envoye" ||
          status === "devis_en_revision"
        ? "primary"
        : status === "en_litige"
          ? "danger"
          : "success";

const ICON: Record<Tone, string> = {
  neutral: "bg-border/70 text-label",
  primary: "bg-primary-soft text-primary-strong",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

/** Chantier de la liste (ligne de artisan_chantiers). */
export type ChantierListItem = {
  chantier_id: string;
  status: ChantierStatus;
  title: string;
  code_postal: string | null;
  ville_nom: string | null;
  client_first_name: string | null;
  client_last_name: string | null;
  appointment_at: string | null;
  start_at: string | null;
  /** Fin du dernier jour de travaux posé (F-268). */
  works_end_at?: string | null;
  /** Métier : tuile de la carte quand il n'y a pas de photo (lot 102). */
  trade_code?: string | null;
  /** Chantier d'un client du carnet (F-285, ADR 0480). */
  origin?: string | null;
};

/** Pastille « Mon client » des chantiers du carnet. */
function MineBadge() {
  return (
    <span className="rounded-pill bg-primary-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-primary-strong">
      {fr.pro.clients.chip}
    </span>
  );
}

/** Prochaine étape d'un chantier (`chantierNext`) : date à venir, devis à envoyer, ou l'attendu. */
function nextStep(r: ChantierListItem, now: Date): { text: string; dated: boolean } {
  const next = chantierNext(r, now);
  if (next.kind === "rdv" && next.at)
    return { text: t.appointmentOn(formatDayInline(next.at), formatTime(next.at)), dated: true };
  if (next.kind === "demarrage" && next.at)
    return { text: t.startOn(formatDayInline(next.at), formatTime(next.at)), dated: true };
  if (next.kind === "travaux" && next.at)
    return { text: t.worksUntil(formatDayInline(next.at)), dated: true };
  if (next.kind === "devis_a_envoyer") return { text: l.quoteToSend, dated: false };
  return { text: l.next[r.status], dated: false };
}

/** Avancement en cinq segments (signature → réception), comme la frise de la fiche (ADR 0246). */
function Progress({ status }: { status: ChantierStatus }) {
  const step = chantierStepIndex(status);
  if (step === null) return <span />;
  const total = CHANTIER_STEPS.length;
  const label = step >= total ? l.stepsDone : l.stepOf(l.steps[step] ?? "", step + 1, total);
  return (
    <span className="flex flex-col gap-1.5 [grid-area:prog]">
      <span aria-hidden="true" className="flex gap-[3px]">
        {CHANTIER_STEPS.map((s, i) => (
          <span
            key={s}
            className={`h-1.5 w-5 rounded-pill @3xl:w-6 ${
              i < step ? "bg-success" : i === step ? "bg-primary" : "bg-border"
            }`}
          />
        ))}
      </span>
      <span className="text-[0.8125rem] font-semibold text-label">
        <span className="sr-only">{l.progressLabel}</span>
        {label}
      </span>
    </span>
  );
}

const grid =
  "grid grid-cols-[minmax(0,1fr)_auto_auto] [grid-template-areas:'main_main_chev'_'next_next_next'_'prog_stat_stat'] @3xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_10.5rem_11rem_1.25rem] @3xl:[grid-template-areas:'main_next_prog_stat_chev'] gap-x-5";

/**
 * Chantiers de l'artisan (F-18), refonte « Nette » (ADR 0248) : une ligne par chantier dans un
 * seul cadre — prochaine étape, avancement en cinq segments, état en pastille. En tableau quand
 * la liste est large (requête de conteneur), en cartes sinon (téléphone, accueil). Exemples
 * (ADR 0184) : pastille « Exemple », liens vers les pages d'exemples (`base`).
 */
export function ChantierList({
  rows,
  label,
  base = "/pro",
  example = false,
}: {
  rows: readonly ChantierListItem[];
  label?: string;
  base?: string;
  example?: boolean;
}) {
  const now = new Date();
  return (
    <div className="@container overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <div
        aria-hidden="true"
        className={`${grid} hidden border-b border-border bg-background px-5 py-3 text-[0.8125rem] font-semibold text-muted-foreground @3xl:grid`}
      >
        <span className="[grid-area:main]">{l.columns.chantier}</span>
        <span className="[grid-area:next]">{l.columns.next}</span>
        <span className="[grid-area:prog]">{l.columns.progress}</span>
        <span className="[grid-area:stat]">{l.columns.status}</span>
      </div>
      <ul aria-label={label} className="divide-y divide-border">
        {rows.map((r) => {
          const client = [r.client_first_name, r.client_last_name].filter(Boolean).join(" ");
          const next = nextStep(r, now);
          const tone = chantierTone(r.status);
          const NextIcon = next.dated ? CalendarDays : Clock;
          return (
            <li key={r.chantier_id}>
              <Link
                href={`${base}/chantiers/${r.chantier_id}` as Route}
                className={`${grid} items-center gap-y-3 px-4 py-4 transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none @3xl:px-5`}
              >
                <span className="flex min-w-0 items-center gap-3.5 [grid-area:main]">
                  <span
                    className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${ICON[tone]}`}
                  >
                    <HardHat aria-hidden="true" className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="text-base leading-snug font-semibold @3xl:truncate">
                        {r.title}
                      </span>
                      {example && <ExampleBadge />}
                      {r.origin === "client" && <MineBadge />}
                    </span>
                    <span className="truncate text-sm text-muted-foreground">
                      {[[r.code_postal, r.ville_nom].filter(Boolean).join(" "), client]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </span>
                <span className="flex items-center gap-2 text-sm font-semibold text-label [grid-area:next]">
                  <NextIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  {next.text}
                </span>
                <Progress status={r.status} />
                <span className="self-end justify-self-end [grid-area:stat] @3xl:self-center @3xl:justify-self-start">
                  <SheetChip tone={tone} dot>
                    {t.status[r.status]}
                  </SheetChip>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-5 text-muted-foreground [grid-area:chev]"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const roundEuros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/**
 * Chantiers en cartes (lot 102, F-246, ADR 0444), comme dans l'appli : dernière photo du fil (sinon
 * la tuile du métier) avec le liseré et la pastille de l'étape, « Étape n sur 6 », titre, lieu et
 * client, barres d'étapes, prochaine étape et, pour qui voit l'argent, la part payée du devis signé.
 */
export function ChantierCards({
  rows,
  photos = {},
  money = {},
  base = "/pro",
  example = false,
  label,
}: {
  rows: readonly ChantierListItem[];
  /** Chantier → photo signée. */
  photos?: Readonly<Record<string, string>>;
  /** Chantier → payé et total du devis signé (centimes) ; vide sans droit sur l'argent. */
  money?: Readonly<Record<string, { paidCents: number; totalCents: number }>>;
  base?: string;
  example?: boolean;
  label?: string;
}) {
  const now = new Date();
  const lc = fr.proLive.chantiers;
  return (
    <ul aria-label={label} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4">
      {rows.map((r) => {
        const stage = artisanStage(r.status);
        const tone = stage ? STAGE_COLORS[stage] : null;
        const client = [r.client_first_name, r.client_last_name].filter(Boolean).join(" ");
        const next = nextStep(r, now);
        const NextIcon = next.dated ? CalendarDays : Clock;
        const paid = money[r.chantier_id];
        const share =
          paid && paid.totalCents > 0 ? Math.min(1, paid.paidCents / paid.totalCents) : 0;
        return (
          <li key={r.chantier_id}>
            <Link
              href={`${base}/chantiers/${r.chantier_id}` as Route}
              className="group flex h-full flex-col overflow-hidden rounded-[1.375rem] border border-border bg-surface shadow-card transition-shadow hover:shadow-raised focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
            >
              <span className="relative block h-32">
                {photos[r.chantier_id] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13)
                  <img
                    src={photos[r.chantier_id]}
                    alt=""
                    className="size-full object-cover motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  <TradeTile
                    trade={r.trade_code}
                    className="size-full rounded-none!"
                    iconClassName="size-10"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-1"
                  style={{ backgroundColor: tone?.fg ?? "var(--color-border-strong)" }}
                />
                <span className="absolute top-2.5 left-2.5">
                  {stage ? (
                    <StageTag stage={stage} status={r.status} short onImage />
                  ) : (
                    <SheetChip tone={chantierTone(r.status)} dot>
                      {t.status[r.status]}
                    </SheetChip>
                  )}
                </span>
              </span>
              <span className="flex flex-1 flex-col gap-2 px-4 pt-3.5 pb-4">
                {stage && (
                  <span className="text-[0.8125rem] font-semibold text-muted-foreground">
                    {lc.stageOf(stageNumber(stage), STAGE_COUNT)}
                  </span>
                )}
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[0.9375rem] leading-snug font-bold">{r.title}</span>
                  {example && <ExampleBadge />}
                  {r.origin === "client" && <MineBadge />}
                </span>
                <span className="-mt-1 truncate text-[0.8125rem] text-muted-foreground">
                  {[r.ville_nom || r.code_postal, client].filter(Boolean).join(" · ")}
                </span>
                {stage && <StageBars stage={stage} />}
                <span className="flex items-center gap-1.5 text-[0.8125rem] font-semibold">
                  <NextIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  {next.text}
                </span>
                {paid && paid.totalCents > 0 && (
                  <span className="mt-auto flex flex-col gap-1.5 pt-1">
                    <span
                      aria-hidden="true"
                      className="h-1.5 overflow-hidden rounded-pill bg-background"
                    >
                      <span
                        className="block h-full rounded-pill bg-success"
                        style={{ width: `${Math.round(share * 100)}%` }}
                      />
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {lc.paid(
                        roundEuros.format(paid.paidCents / 100),
                        roundEuros.format(paid.totalCents / 100),
                      )}
                    </span>
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
