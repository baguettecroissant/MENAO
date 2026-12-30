import { shortTitle } from "@menao/core";
import type { RequestDetail } from "@menao/validation";
import {
  CalendarDays,
  ClipboardCheck,
  Clock,
  Gauge,
  Home,
  Info,
  MapPin,
  Ruler,
  Sparkles,
  Star,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { OpportunityActions } from "@/app/pro/(espace)/demandes/[id]/opportunity-actions";
import { TradeTools } from "@/components/objects/trade-tools";
import { fr } from "@/i18n/fr";
import type { AppointmentAgenda } from "@/lib/artisan/agenda";
import type { JobRange } from "@/lib/artisan/job-range";
import type { RequestSizeView } from "@/lib/artisan/request-size";
import type { QuoteDraftCardState } from "@/lib/artisan/quote-auto-draft";
import { formatDay, formatTimeAgo } from "@/lib/format";
import { RequestAdvice, RequestAdviceCard } from "./agent/request-advice";
import { ExampleLock } from "./examples";
import { ExpertiseButton } from "./expertise-button";
import { Fold, FoldGroup } from "./fold";
import { ResponseRing } from "./live/live-kit";
import { PartnerRecommendations, type PartnerOption } from "./partner-recommendations";
import { RequestReport } from "./request-report";
import { QuoteDraftCard, QuoteDraftCheckList } from "./quote-draft-card";
import {
  RequestBrief,
  RequestCallback,
  RequestContact,
  RequestContactLocked,
  RequestDetails,
  RequestWords,
  requestHomeLine,
  requestWhat,
  requestWhen,
} from "./request-blocks";
import { RequestSize } from "./request-size-card";
import { SheetChip, SheetPage, SheetTop, sheetCard } from "./sheet";

const t = fr.pro.onboarding.requests;
const st = fr.pro.sheet;

export type ClientReputation = {
  ratings: number;
  welcome: number;
  clarity: number;
  payment: number;
};

/** Sous ce délai, le bandeau du temps restant passe au rouge. */
const URGENT_HOURS = 24;

/**
 * Opportunité (F-17), écran simplifié (F-454, ADR 0616) : quatre repères, les mots du client, et la
 * décision (à droite sur ordinateur, en bas de l'écran sur téléphone). Le reste tient en lignes qui
 * s'ouvrent. Exemple (ADR 0184) : mêmes blocs, actions inactives.
 */
export function RequestOpportunityView({
  r,
  photoUrls,
  left,
  open,
  minDate,
  trades,
  agenda,
  proposedSlots = null,
  clientReputation,
  partners,
  draftCard = null,
  size = null,
  jobRange = null,
  tradeCode = null,
  km = null,
  base = "/pro",
  example = false,
}: {
  r: RequestDetail;
  photoUrls: string[];
  left: { hours: number; minutes: number } | null;
  open: boolean;
  minDate: string;
  trades: readonly { code: string; label: string }[];
  agenda?: AppointmentAgenda;
  /** Créneaux proposés en attente du choix du client (ADR 0222). */
  proposedSlots?: readonly string[] | null;
  clientReputation: ClientReputation | null;
  partners: readonly PartnerOption[];
  /** Brouillon de devis préparé dès l'acceptation (F-235, maquette du lot 94). */
  draftCard?: QuoteDraftCardState | null;
  /** Taille estimée par MENAO (F-334, ADR 0517) ; null sans estimation. */
  size?: RequestSizeView | null;
  /** Taille de chantiers de l'artisan, rappelée au refus « trop petit » ou « trop gros ». */
  jobRange?: JobRange | null;
  /** Métier de la demande : la vignette quand le client n'a pas mis de photo. */
  tradeCode?: string | null;
  /** Distance depuis l'entreprise, en kilomètres. */
  km?: number | null;
  base?: string;
  example?: boolean;
}) {
  const name = r.client.first_name;
  const accepted = r.status === "acceptee";
  const waiting = r.status === "envoyee" && left !== null;
  // L'instant de la lecture, celui du temps restant : même anneau au serveur et dans le navigateur.
  const now = left
    ? new Date(Date.parse(r.expires_at) - (left.hours * 60 + left.minutes) * 60_000)
    : null;
  const urgent = left !== null && left.hours < URGENT_HOURS;
  const leftLine = left
    ? fr.proLive.hoursLeftLabel(Math.max(left.hours, left.minutes ? 1 : 0))
    : "";
  const what = requestWhat(r);
  const homeLine = requestHomeLine(r);
  const checks = draftCard?.kind === "ready" ? draftCard.checks : [];
  const facts: [LucideIcon, string, string | null][] = [
    [
      MapPin,
      st.facts.where,
      r.ville_nom && km ? st.whereNear(r.ville_nom, Math.round(km)) : r.ville_nom,
    ],
    [Wallet, st.facts.budget, r.budget ? fr.search.budgets[r.budget] : null],
    [CalendarDays, st.facts.when, requestWhen(r)],
    [Ruler, st.facts.what, what ?? r.trade],
  ];

  const page = (
    <SheetPage>
      <div className="flex flex-col gap-4 pb-6 sm:gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start lg:gap-x-6 lg:pb-0 xl:grid-cols-[minmax(0,1fr)_23.25rem] xl:gap-x-7">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
          <SheetTop
            backHref={`${base}/demandes`}
            backLabel={st.backRequests}
            picture={
              photoUrls[0] ? (
                // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire
                <img src={photoUrls[0]} alt="" className="size-full object-cover" />
              ) : (
                <TradeTools trade={tradeCode} seed={r.id} show="all" className="size-full" />
              )
            }
            chips={
              <>
                {r.urgence && (
                  <SheetChip tone="danger" dot>
                    {t.urgent}
                  </SheetChip>
                )}
                {!waiting && (
                  <SheetChip tone={accepted ? "success" : "neutral"} dot>
                    {t.status[r.status]}
                  </SheetChip>
                )}
              </>
            }
            title={(r.summary && shortTitle(r.summary)) || r.trade || t.title}
            meta={[
              name,
              [r.code_postal, r.ville_nom].filter(Boolean).join(" "),
              now
                ? st.receivedAgo(formatTimeAgo(r.created_at, now))
                : st.received(formatDay(r.created_at)),
            ]
              .filter(Boolean)
              .join(" · ")}
          />
          <RequestAdviceCard client={name ?? fr.pro.followUp.yourClientFallback} />
          {waiting && (
            <p
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 font-semibold lg:hidden ${
                urgent ? "bg-danger-soft text-danger" : "bg-primary-soft text-ink"
              }`}
            >
              <Clock aria-hidden="true" className="size-5 shrink-0" />
              {leftLine}
            </p>
          )}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 rounded-card border border-border bg-surface p-4.5 shadow-card sm:p-6 xl:flex xl:justify-between">
            {facts.map(([Icon, label, value]) => (
              <div key={label} className="flex min-w-0 items-center gap-3.5">
                <Icon aria-hidden="true" className="size-5 shrink-0 text-ink" />
                <span className="flex min-w-0 flex-col">
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="line-clamp-2 leading-snug font-semibold">{value ?? st.unknown}</dd>
                </span>
              </div>
            ))}
          </dl>
          {r.hors_zone && <Notice>{t.outsideZone}</Notice>}
          {r.autres_metiers.length > 0 && (
            // Chantier à plusieurs métiers (ADR 0167) : phrase complète, bien visible.
            <Notice>{t.otherTrades(r.autres_metiers.join(", "))}</Notice>
          )}
          <section aria-labelledby="mots-du-client" className={sheetCard}>
            <h2
              id="mots-du-client"
              className="font-sans text-base font-normal text-muted-foreground"
            >
              {st.writes(name)}
            </h2>
            <RequestWords detail={r} photoUrls={photoUrls} />
            {!accepted && <RequestCallback detail={r} />}
          </section>
          <FoldGroup>
            {r.artisan_brief && (
              <Fold icon={Sparkles} title={st.briefTitle} detail={r.artisan_brief} brief>
                <RequestBrief detail={r} />
              </Fold>
            )}
            {checks.length > 0 && (
              <Fold
                icon={ClipboardCheck}
                title={fr.pro.quoteDraft.checksTitle}
                detail={checks.join(", ")}
                brief
              >
                <QuoteDraftCheckList checks={checks} />
              </Fold>
            )}
            <Fold icon={Home} title={st.home.title} detail={homeLine ?? st.homeEmpty} brief>
              <RequestDetails detail={r} />
            </Fold>
            {size && (
              <Fold icon={Gauge} title={st.sizeTitle} detail={size.headline} brief>
                <RequestSize size={size} budget={r.budget} />
              </Fold>
            )}
            {clientReputation && (
              <Fold
                icon={Star}
                title={fr.pro.clientRating.reputationTitle}
                detail={fr.pro.clientRating.reputation(clientReputation.ratings)}
              >
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {(["welcome", "clarity", "payment"] as const).map((key) => (
                    <div key={key} className="flex flex-col gap-0.5">
                      <dt className="text-[0.8125rem] text-muted-foreground">
                        {fr.pro.clientRating.criteria[key]}
                      </dt>
                      <dd className="font-display text-[1.375rem] font-bold tabular-nums">
                        {fr.review.percent(clientReputation[key])}
                      </dd>
                    </div>
                  ))}
                </dl>
              </Fold>
            )}
            {partners.length > 0 && (
              <Fold icon={Users} title={fr.pro.partners.title} detail={fr.pro.partners.lead} brief>
                <PartnerRecommendations
                  requestId={r.id}
                  clientFirstName={name ?? fr.pro.partners.client}
                  options={[...partners]}
                />
              </Fold>
            )}
            {open && (
              <ExampleLock locked={example}>
                <ExpertiseButton requestId={r.id} trades={trades} variant="row" />
              </ExampleLock>
            )}
          </FoldGroup>
          <div className="flex justify-center lg:justify-start">
            <ExampleLock locked={example}>
              <RequestReport request={r} />
            </ExampleLock>
          </div>
        </div>

        {/* Un seul jeu de boutons : carte à droite sur ordinateur, collée en bas sur téléphone. */}
        <div className="contents lg:sticky lg:top-6 lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
          {open && (
            <section
              data-dock
              aria-label={waiting ? st.waiting(name) : t.fixAppointment}
              className="z-20 max-lg:sticky max-lg:bottom-0 max-lg:order-last max-lg:-mx-4 max-lg:-mb-6 max-lg:border-t max-lg:border-border max-lg:bg-[#fffdf8] max-lg:px-4 max-lg:pt-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:max-lg:-mx-6 sm:max-lg:px-6 lg:flex lg:flex-col lg:gap-5 lg:rounded-card lg:border lg:border-border lg:bg-surface lg:p-6 lg:shadow-card"
            >
              {waiting && now && (
                <div className="hidden items-center gap-4 lg:flex">
                  <ResponseRing
                    createdAt={r.created_at}
                    expiresAt={r.expires_at}
                    now={now}
                    size={66}
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-display text-xl leading-tight font-bold tracking-[-0.03em]">
                      {st.waiting(name)}
                    </span>
                    <span
                      className={`text-sm ${urgent ? "font-semibold text-danger" : "text-muted-foreground"}`}
                    >
                      {leftLine}
                    </span>
                  </span>
                </div>
              )}
              <ExampleLock locked={example} note>
                <OpportunityActions
                  requestId={r.id}
                  clientFirstName={name}
                  minDate={minDate}
                  canRefuse={r.status === "envoyee"}
                  partnersAfterRefusal={partners.some((p) => p.sameProject)}
                  agenda={agenda}
                  proposedSlots={proposedSlots}
                  jobRange={jobRange}
                  layout="bar"
                />
              </ExampleLock>
              {!accepted && (
                <RequestContactLocked className="hidden border-t border-border pt-4 lg:flex" />
              )}
            </section>
          )}
          {draftCard && draftCard.kind !== "locked" && (
            <QuoteDraftCard
              state={draftCard}
              requestId={r.id}
              chantierId={null}
              clientFirstName={name ?? fr.pro.followUp.yourClientFallback}
              refresh={{ kind: "demande", id: r.id }}
              base={base}
              example={example}
            />
          )}
          {accepted && (
            <section aria-label={st.clientCard} className={sheetCard}>
              <RequestContact detail={r} />
            </section>
          )}
          {open && !accepted && <RequestContactLocked className="px-1 lg:hidden" />}
        </div>
      </div>
    </SheetPage>
  );
  return open && !example ? <RequestAdvice requestId={r.id}>{page}</RequestAdvice> : page;
}

function Notice({ children }: { children: string }) {
  return (
    <p className="flex items-start gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-[0.9375rem] text-primary-strong">
      <Info aria-hidden="true" className="mt-0.5 size-[1.125rem] shrink-0" />
      {children}
    </p>
  );
}
