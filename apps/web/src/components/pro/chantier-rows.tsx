import {
  ARTISAN_STAGES,
  artisanStage,
  chantierNext,
  chantierTask,
  type ArtisanStage,
  type ChantierStatus,
  type ChantierTask,
} from "@menao/core";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { TradeTools } from "@/components/objects/trade-tools";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayNear, formatDayRelative, formatEuros, formatTime } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { ExampleBadge } from "./examples";
import { STAGE_COUNT, stageNumber } from "./live/live-kit";

const t = fr.proLive.chantiers;
const l = fr.pro.worklists;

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
  /** Métier : ses outils, quand il n'y a pas de photo (lot 102). */
  trade_code?: string | null;
  /** Chantier d'un client du carnet (F-285, ADR 0480). */
  origin?: string | null;
};

/** Lu après la liste : photo, argent et date d'envoi du devis. */
export type ChantierExtras = {
  photos?: Readonly<Record<string, string>>;
  /** Payé et total du devis signé (centimes) ; vide sans droit sur l'argent. */
  money?: Readonly<Record<string, { paidCents: number; totalCents: number }>>;
  sentAt?: Readonly<Record<string, string>>;
};

/** Ce qui se passe ensuite, en quelques mots : le geste attendu, la date, ou ce qu'on attend. */
function nextLine(
  r: ChantierListItem,
  task: ChantierTask | null,
  sentAt: string | undefined,
  now: Date,
): string {
  const name = r.client_first_name ?? fr.pro.followUp.yourClientFallback;
  if (task === "faire_devis" && r.appointment_at === null) return l.quoteToSend;
  if (task) return t.tasks[task].line(name);
  const next = chantierNext(r, now);
  if (next.at) {
    const day = formatDayRelative(next.at, t.days, (iso) => formatDayNear(iso, now), now);
    if (next.kind === "rdv") return t.visit(day, formatTime(next.at));
    if (next.kind === "demarrage") return t.starts(day);
    if (next.kind === "travaux") return t.until(formatDayNear(next.at, now));
  }
  // Visite passée : le chef et l'ouvrier, qui ne font pas le devis, le savent aussi.
  if (next.kind === "devis_a_envoyer") return l.quoteToSend;
  if (r.status === "devis_envoye" && sentAt) return t.sentOn(formatDayNear(sentAt, now));
  return l.next[r.status];
}

/** Six petits traits : étapes faites, en cours, à venir. */
function Steps({ stage }: { stage: ArtisanStage }) {
  const index = ARTISAN_STAGES.indexOf(stage);
  return (
    <span aria-hidden="true" className="flex w-[5.25rem] gap-1.5 @3xl:w-full">
      {ARTISAN_STAGES.map((s, i) => (
        <span
          key={s}
          className={`h-1.5 flex-1 rounded-pill ${
            i < index || stage === "clos" ? "bg-ink" : i === index ? "bg-primary" : "bg-[#e5e8f0]"
          }`}
        />
      ))}
    </span>
  );
}

/**
 * Chantiers en lignes (F-454, ADR 0616) : petite photo, titre et client, étape en six traits, ce qui
 * vient ensuite et, quand c'est à l'artisan de jouer, le bouton qui y mène. En tableau quand la liste
 * est large (requête de conteneur), empilé sinon.
 */
export function ChantierRows({
  rows,
  now,
  can = () => true,
  photos = {},
  money = {},
  sentAt = {},
  base = "/pro",
  example = false,
  labelledBy,
}: ChantierExtras & {
  rows: readonly ChantierListItem[];
  now: Date;
  /** Gestes permis par la place dans l'équipe. */
  can?: (task: ChantierTask) => boolean;
  base?: string;
  example?: boolean;
  labelledBy?: string;
}) {
  return (
    <ul aria-labelledby={labelledBy} className="@container divide-y divide-border">
      {rows.map((r) => {
        const id = r.chantier_id;
        const found = chantierTask(r, now);
        const task = found && can(found) ? found : null;
        const stage = artisanStage(r.status);
        // « Date fixée » serait faux tant que l'artisan doit la fixer.
        const name = stage
          ? ((found === "fixer_date" ? undefined : fr.proLive.stageNow[r.status]) ??
            fr.proLive.stages[stage])
          : null;
        const client = [r.client_first_name, r.client_last_name].filter(Boolean).join(" ");
        const paid = money[id];
        const href = `${base}/chantiers/${id}`;
        return (
          <li
            key={id}
            className="relative grid grid-cols-[3.375rem_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-3 p-4 transition-colors focus-within:bg-background hover:bg-background @3xl:grid-cols-[3.375rem_minmax(0,1.7fr)_9.5rem_minmax(0,1fr)_10.75rem] @3xl:gap-x-5 @3xl:px-5.5"
          >
            <span className="size-[3.375rem] self-start overflow-hidden rounded-[0.875rem] @3xl:self-center">
              {photos[id] ? (
                // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13)
                <img src={photos[id]} alt="" className="size-full object-cover" />
              ) : (
                <TradeTools trade={r.trade_code} seed={id} show="all" className="size-full" />
              )}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex min-w-0 items-center gap-2 @max-3xl:flex-wrap">
                {/* Toute la ligne ouvre la fiche. */}
                <Link
                  href={href as AnyRoute}
                  className="line-clamp-2 leading-snug font-semibold outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-4 focus-visible:after:ring-primary/20 focus-visible:after:ring-inset @3xl:line-clamp-1"
                >
                  {r.title}
                </Link>
                {example && <ExampleBadge />}
              </span>
              <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                <span className="truncate">
                  {[client, r.ville_nom || r.code_postal].filter(Boolean).join(" · ")}
                </span>
                {r.origin === "client" && (
                  <span className="shrink-0 rounded-pill bg-primary-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-primary-strong">
                    {fr.pro.clients.chip}
                  </span>
                )}
              </span>
            </span>
            <span className="flex flex-col gap-1.5 text-sm @max-3xl:col-start-2 @max-3xl:row-start-2">
              <span className="flex items-center gap-2.5 @3xl:flex-col-reverse @3xl:items-stretch @3xl:gap-1.5">
                {stage && <Steps stage={stage} />}
                <span>
                  <b className="font-semibold">{name ?? fr.pro.chantiers.status[r.status]}</b>
                  {stage && (
                    <span className="text-muted-foreground @max-3xl:sr-only">
                      {" "}
                      · {t.stageShort(stageNumber(stage), STAGE_COUNT)}
                    </span>
                  )}
                </span>
              </span>
            </span>
            <span
              className={`flex flex-col text-[0.9375rem] leading-snug @max-3xl:col-start-2 @max-3xl:row-start-3 @max-3xl:-mt-1.5 @max-3xl:text-sm @max-3xl:text-muted-foreground`}
            >
              {nextLine(r, task, sentAt[id], now)}
              {paid && paid.paidCents > 0 && (
                <span className="hidden text-sm text-muted-foreground tabular-nums @3xl:block">
                  {t.paid(formatEuros(paid.paidCents), formatEuros(paid.totalCents))}
                </span>
              )}
            </span>
            {task ? (
              <Link
                href={
                  (task === "faire_devis" || task === "revoir_devis"
                    ? `${href}/devis`
                    : href) as AnyRoute
                }
                className={`${buttonClasses({ size: "md" })} relative z-10 justify-self-end @xl:@max-3xl:col-start-3 @xl:@max-3xl:row-span-3 @xl:@max-3xl:row-start-1 @max-xl:col-span-full @max-xl:w-full`}
              >
                {t.tasks[task].action}
                <span className="sr-only"> : {r.title}</span>
              </Link>
            ) : (
              <ChevronRight
                aria-hidden="true"
                className="size-5 justify-self-end text-subtle-foreground @max-3xl:col-start-3 @max-3xl:row-start-1"
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
