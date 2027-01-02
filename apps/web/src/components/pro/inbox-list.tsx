import { isNewRequest, RESPONSE_URGENT_HOURS, responseWindow, shortTitle } from "@menao/core";
import { ChevronRight, Euro, Inbox, MapPin } from "lucide-react";
import Link from "next/link";
import type { MouseEvent } from "react";
import { fr } from "@/i18n/fr";
import { firstOfMonth, formatTimeAgo } from "@/lib/format";
import { ExampleBadge } from "./examples";
import { ResponseRing, Thumb } from "./live/live-kit";
import { SheetChip } from "./sheet";
import { buttonClasses } from "@/components/ui";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.onboarding.requests;
const lr = fr.proLive.requests;
const dayBrief = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});

const statusTone = {
  envoyee: "primary",
  acceptee: "success",
  refusee: "neutral",
  expiree: "neutral",
  annulee: "neutral",
  a_verifier: "neutral",
} as const;

/** Demande de la liste (ligne de artisan_inbox), avec la vignette déjà signée. */
export type InboxItem = {
  request_id: string;
  status: keyof typeof statusTone;
  urgence: boolean;
  trade_label: string | null;
  summary: string | null;
  code_postal: string | null;
  ville_nom: string | null;
  date_mode: string;
  date_souhaitee: string | null;
  expires_at: string;
  created_at: string;
  client_first_name: string | null;
  thumbUrl: string | null;
  /** Lot 101 (artisan_inbox) : budget annoncé, distance depuis l'entreprise, code du métier. */
  budget?: keyof typeof fr.search.budgets | null;
  distance_km?: number | null;
  trade_code?: string | null;
};

/** Clic sur une demande : en grand écran, la page Demandes l'affiche à côté de la liste. */
export type InboxOpen = (id: string, event: MouseEvent<HTMLAnchorElement>) => void;

const rowLink =
  "grid items-start gap-x-3.5 gap-y-2.5 px-4 py-4 transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:items-center sm:px-5";

/**
 * Demandes reçues (F-16, F-17). `open` : demandes à traiter en grandes cartes (F-454, ADR 0616) :
 * photo ou outils du métier, lieu, budget, délai de réponse et « Voir la demande », en bouton plein
 * sur la plus pressée seulement. `done` : lignes courtes, sans cadre (la ligne repliée en est un). Exemples (ADR 0184) : pastille « Exemple », liens vers les pages d'exemples (`base`).
 * `onOpen` et `selectedId` : aperçu à côté de la liste en grand écran (page Demandes).
 */
export function InboxList({
  rows,
  now,
  variant = "open",
  label,
  base = "/pro",
  example = false,
  onOpen,
  selectedId = null,
}: {
  rows: readonly InboxItem[];
  now: Date;
  variant?: "open" | "done";
  label?: string;
  base?: string;
  example?: boolean;
  onOpen?: InboxOpen;
  selectedId?: string | null;
}) {
  if (variant === "open") {
    return (
      <ul aria-label={label} className="flex flex-col gap-3">
        {rows.map((r, i) => (
          <li key={r.request_id}>
            <OpenCard
              r={r}
              first={i === 0}
              aside={selectedId !== null}
              now={now}
              base={base}
              example={example}
              onOpen={onOpen}
              selected={selectedId === r.request_id}
            />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul aria-label={label} className="divide-y divide-border">
      {rows.map((r) => (
        <li key={r.request_id}>
          <DoneRow
            r={r}
            base={base}
            example={example}
            onOpen={onOpen}
            selected={selectedId === r.request_id}
          />
        </li>
      ))}
    </ul>
  );
}

/** Lien d'une demande : avec `onOpen`, le clic est d'abord proposé à la page (aperçu). */
function linkProps(r: InboxItem, base: string, onOpen?: InboxOpen) {
  return {
    href: `${base}/demandes/${r.request_id}` as AnyRoute,
    // La page traite elle-même le clic (aperçu en grand écran, sinon la fiche sans serveur).
    ...(onOpen
      ? {
          "data-nav": "local",
          onClick: (event: MouseEvent<HTMLAnchorElement>) => onOpen(r.request_id, event),
        }
      : {}),
  };
}

function OpenCard({
  r,
  first,
  aside,
  now,
  base,
  example,
  onOpen,
  selected,
}: {
  r: InboxItem;
  /** La plus pressée : son bouton est le seul plein de la page. */
  first: boolean;
  /** Aperçu à côté de la liste : en grand écran, la carte se choisit, sans bouton. */
  aside: boolean;
  now: Date;
  base: string;
  example: boolean;
  onOpen?: InboxOpen;
  selected: boolean;
}) {
  const fresh = !r.urgence && isNewRequest(r.created_at, now);
  const place = [
    [r.code_postal, r.ville_nom].filter(Boolean).join(" "),
    r.distance_km !== null && r.distance_km !== undefined ? lr.distance(r.distance_km) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const budget = r.budget ? fr.search.budgets[r.budget] : null;
  const who = [r.client_first_name, formatTimeAgo(r.created_at, now)].filter(Boolean).join(" · ");
  const { hours } = responseWindow(r.created_at, r.expires_at, now);
  // Choisie (aperçu à côté, grand écran seulement) : cerclée de bleu ; urgente : de rouge clair.
  const ring = [
    r.urgence ? "ring-2 ring-danger/25" : "",
    selected ? "2xl:ring-2 2xl:ring-primary 2xl:shadow-raised" : "",
  ].join(" ");
  return (
    <Link
      {...linkProps(r, base, onOpen)}
      aria-current={selected ? "true" : undefined}
      className={`@container block rounded-card border border-border bg-surface shadow-card transition-shadow hover:shadow-raised focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${ring}`}
    >
      <span className="flex flex-col gap-4 p-4 @2xl:flex-row @2xl:items-center @2xl:gap-6 @2xl:p-5">
        <span className="flex min-w-0 flex-1 items-start gap-3.5 @2xl:items-center @2xl:gap-5">
          <Thumb
            url={r.thumbUrl}
            trade={r.trade_code}
            seed={r.request_id}
            className="size-20 rounded-2xl @2xl:size-28"
          />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="flex flex-wrap items-center gap-1.5">
              {example && <ExampleBadge />}
              {r.trade_label && <SheetChip>{r.trade_label}</SheetChip>}
              {r.urgence && (
                <SheetChip tone="danger" dot>
                  {t.urgent}
                </SheetChip>
              )}
              {fresh && (
                <SheetChip tone="success" dot>
                  {lr.newChip}
                </SheetChip>
              )}
            </span>
            <span className="font-display text-[1.1875rem] leading-snug font-semibold text-pretty @2xl:text-[1.375rem]">
              {r.summary ? shortTitle(r.summary) : r.trade_label}
            </span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.9375rem] text-label">
              {place && (
                <span className="inline-flex items-center gap-1">
                  <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                  {place}
                </span>
              )}
              {budget && (
                <span className="inline-flex items-center gap-1">
                  <Euro aria-hidden="true" className="size-3.5 shrink-0" />
                  {budget}
                </span>
              )}
            </span>
            {who && <span className="text-sm text-muted-foreground">{who}</span>}
          </span>
        </span>
        <span className="flex shrink-0 items-center justify-between gap-3 @2xl:flex-col @2xl:items-end">
          {r.status === "envoyee" ? (
            <span className="flex min-w-0 items-center gap-2.5">
              <ResponseRing createdAt={r.created_at} expiresAt={r.expires_at} now={now} size={46} />
              <span
                className={`max-w-32 text-sm leading-tight font-semibold ${hours <= RESPONSE_URGENT_HOURS ? "text-danger" : "text-label"}`}
              >
                {lr.toAnswer}
              </span>
            </span>
          ) : (
            <SheetChip tone={statusTone[r.status]} dot>
              {t.status[r.status]}
            </SheetChip>
          )}
          <span
            className={`${buttonClasses({ variant: first ? "primary" : "secondary", block: false })} shrink-0 ${aside ? "2xl:hidden" : ""}`}
          >
            {lr.see}
          </span>
        </span>
      </span>
    </Link>
  );
}

function DoneRow({
  r,
  base,
  example,
  onOpen,
  selected,
}: {
  r: InboxItem;
  base: string;
  example: boolean;
  onOpen?: InboxOpen;
  selected: boolean;
}) {
  return (
    <Link
      {...linkProps(r, base, onOpen)}
      aria-current={selected ? "true" : undefined}
      className={`${rowLink} ${selected ? "2xl:bg-primary-soft/60" : ""} grid-cols-[auto_minmax(0,1fr)_auto] py-3.5 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]`}
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-background text-ink">
        <Inbox aria-hidden="true" className="size-5" />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-base font-semibold sm:truncate">
            {r.summary ? shortTitle(r.summary) : r.trade_label}
          </span>
          {example && <ExampleBadge />}
        </span>
        <span className="text-sm text-muted-foreground">
          {[
            r.trade_label,
            [r.code_postal, r.ville_nom].filter(Boolean).join(" "),
            r.client_first_name,
            firstOfMonth(dayBrief.format(new Date(r.created_at))),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <span className="max-sm:col-start-2 max-sm:row-start-2">
        <SheetChip tone={statusTone[r.status]}>{t.status[r.status]}</SheetChip>
      </span>
      <ChevronRight
        aria-hidden="true"
        className="size-5 text-muted-foreground max-sm:col-start-3 max-sm:row-start-1 max-sm:self-center"
      />
    </Link>
  );
}
