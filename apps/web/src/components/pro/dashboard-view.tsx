import type { DashboardActivity, TodoItem } from "@menao/core";
import { ArrowRight, ChevronRight, MapPin } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { DayLeaf } from "@/components/objects/objects";
import { ChantierRows } from "@/components/pro/chantier-rows";
import { MonthCard, TodayCard, TodoCard, WatchGroup } from "@/components/pro/live/home-blocks";
import { NewButton } from "@/components/pro/quick/new-button";
import { Alert, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { DashboardAppointment } from "@/lib/artisan/dashboard-data";
import { settingsHref } from "@/lib/artisan/settings-paths";
import { appTheme } from "@/lib/fonts";
import { formatDayLong, formatTime, formatToday } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.dashboard;

/** Colonne de l'accueil. */
const COLUMN = "mx-auto w-full max-w-app px-4 sm:px-6 xl:px-10";

/** Date, « Bonjour » et le bouton, sur le fond uni de la page (F-448). */
function Hello({
  now,
  title,
  lead,
  children,
}: {
  now: Date;
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header
      className={`${COLUMN} flex flex-wrap items-center justify-between gap-x-8 gap-y-5 pt-5 pb-4 sm:pt-8 sm:pb-6 3xl:pt-12`}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-muted-foreground">{formatToday(now)}</p>
        <h1 className="mt-1 text-[1.9375rem] leading-[1.05] sm:text-[2.5rem] 3xl:text-[3rem]">
          {title}
        </h1>
        {lead && <p className="mt-1.5 text-base text-label 3xl:text-lg">{lead}</p>}
      </div>
      {children}
    </header>
  );
}

/** La place de l'en-tête, dès le clic, le temps que les chiffres arrivent : rien ne saute ensuite. */
export function HelloLoading() {
  const bar = "block animate-pulse rounded-md bg-border/70 motion-reduce:animate-none";
  return (
    <div className={`${COLUMN} flex flex-col gap-2.5 pt-5 pb-4 sm:pt-8 sm:pb-6 3xl:pt-12`}>
      <span className={`${bar} h-4 w-32`} />
      <span className={`${bar} h-9 w-60`} />
    </div>
  );
}

/**
 * Accueil de l'artisan (F-16 ; F-454, ADR 0616) : ce qu'il y a à faire, la journée, le mois, puis le
 * reste en lignes. Le même pour les exemples (ADR 0184).
 */
export function DashboardView({
  firstName,
  notices = [],
  visible,
  appointments,
  todo,
  grade = null,
  missingPhoto = false,
  base = "/pro",
  agendaHref = "/pro/agenda",
  banner = null,
  activity,
  live,
  team = null,
  weather = null,
}: {
  firstName: string | null;
  /** Alertes du dossier (documents à renouveler, suspension), comme dans « Mon dossier ». */
  notices?: string[];
  visible: boolean;
  /** Rendez-vous des jours suivants ; ceux du jour sont dans la journée. */
  appointments: DashboardAppointment[];
  todo: TodoItem[];
  /** « Mon niveau » (F-24). */
  grade?: ComponentProps<typeof WatchGroup>["grade"];
  /** Pas encore de photo de profil : une ligne invite à en ajouter une. */
  missingPhoto?: boolean;
  /** Début des liens vers les demandes et chantiers (pages d'exemples, ADR 0184). */
  base?: string;
  /** Lien « Agenda » ; aucun dans les exemples. */
  agendaHref?: string | null;
  /** Carte affichée sous le titre (exemples de l'espace, ADR 0184). */
  banner?: ReactNode;
  /** Équipe du jour et météo (F-487) ; rien dans les exemples. */
  team?: ReactNode;
  weather?: ReactNode;
  activity: Pick<DashboardActivity, "upcomingCents" | "toCollectCents">;
  live: {
    now: Date;
    day: Pick<ComponentProps<typeof TodayCard>, "items" | "currentId">;
    work: ComponentProps<typeof TodayCard>["work"];
    /** Aucun montant pour un chef d'équipe. */
    month: ComponentProps<typeof MonthCard>["month"] | null;
    renewals: ComponentProps<typeof WatchGroup>["renewals"];
    latestReview: ComponentProps<typeof WatchGroup>["review"];
    calls: ComponentProps<typeof TodoCard>["calls"];
    requests: ComponentProps<typeof TodoCard>["requests"];
    clients: ComponentProps<typeof TodoCard>["clients"];
  };
}) {
  return (
    <main className={`flex-1 ${appTheme}`}>
      <Hello now={live.now} title={t.greeting(firstName)}>
        <NewButton />
      </Hello>
      <div className={`${COLUMN} flex flex-col gap-4 pb-8 lg:gap-6 lg:pb-10`}>
        {banner}
        {notices.map((notice) => (
          <Alert key={notice} tone="error">
            {notice} <TextLink href={settingsHref("documents")}>{t.documents}</TextLink>
          </Alert>
        ))}
        {!visible && (
          <Alert tone="info">
            {t.hiddenProfile} <TextLink href="/pro/entreprise">{fr.pro.space.myCompany}</TextLink>
          </Alert>
        )}
        {/* Téléphone : tout à la suite. Ordinateur : l'action et l'argent à gauche, la journée à droite,
            dès que l'écran a la place (sur iPad couché, le menu en prend un tiers). */}
        <div className="@container">
          <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(19rem,min(34%,23.25rem))] @4xl:gap-6 3xl:grid-cols-[minmax(0,1fr)_28rem]">
            <div className="contents @4xl:flex @4xl:min-w-0 @4xl:flex-col @4xl:gap-6">
              <TodoCard
                items={todo}
                base={base}
                calls={live.calls}
                requests={live.requests}
                clients={live.clients}
                now={live.now}
              />
              <div className="@max-4xl:order-1">
                {live.month && (
                  <MonthCard
                    month={live.month}
                    upcomingCents={activity.upcomingCents}
                    toCollectCents={activity.toCollectCents}
                    moneyHref={base === "/pro" ? "/pro/argent" : null}
                  />
                )}
              </div>
            </div>
            <div className="contents @4xl:flex @4xl:min-w-0 @4xl:flex-col @4xl:gap-6">
              <TodayCard
                work={live.work}
                items={live.day.items}
                currentId={live.day.currentId}
                appointments={appointments}
                now={live.now}
                base={base}
                agendaHref={agendaHref}
                weather={weather}
              />
              {team}
              <div className="@max-4xl:order-2">
                <WatchGroup
                  renewals={live.renewals}
                  grade={grade}
                  review={live.latestReview}
                  missingPhoto={missingPhoto}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

/**
 * Rendez-vous et démarrages des jours suivants (F-16), avec le lien vers l'agenda : une carte et
 * une ligne par rendez-vous (refonte « Nette », ADR 0245).
 */
function UpcomingSection({
  appointments,
  base,
  agendaHref,
}: {
  appointments: DashboardAppointment[];
  base: string;
  agendaHref: string | null;
}) {
  return (
    <section
      aria-labelledby="a-venir"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="a-venir" className="text-lg">
          {t.upcoming}
        </h2>
        {agendaHref && (
          <TextLink
            href={agendaHref as AnyRoute}
            className="inline-flex items-center gap-1 text-sm font-semibold"
          >
            {t.openAgenda}
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </TextLink>
        )}
      </div>
      {appointments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.noUpcoming}</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {appointments.map((a) => (
            <li key={`${a.kind}-${a.chantierId}`}>
              <Link
                href={`${base}/chantiers/${a.chantierId}` as AnyRoute}
                className="flex items-center gap-3 rounded-input px-2 py-2.5 transition-colors hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                <DayLeaf iso={a.startsAt} className="w-12" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="line-clamp-2 leading-snug font-semibold">{a.title}</span>
                  <span className="text-sm text-muted-foreground">
                    {[t.kinds[a.kind], formatDayLong(a.startsAt), formatTime(a.startsAt)].join(
                      " · ",
                    )}
                  </span>
                  {a.place && (
                    <span className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
                      <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
                      <span className="truncate">{a.place}</span>
                    </span>
                  )}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Accueil d'un ouvrier (ADR 0241) : ses prochains rendez-vous et les chantiers qui lui sont
 * attribués, sans aucun montant ni demande.
 */
export function WorkerDashboardView({
  now,
  firstName,
  company,
  appointments,
  chantiers,
  day = null,
}: {
  now: Date;
  firstName: string | null;
  company: string | null;
  /** Sa journée et ses consignes (F-487) ; à défaut, ses prochains rendez-vous. */
  day?: ReactNode;
  appointments: DashboardAppointment[];
  chantiers: ComponentProps<typeof ChantierRows>["rows"];
}) {
  return (
    <main className={`flex-1 ${appTheme}`}>
      <Hello now={now} title={t.greeting(firstName)} lead={t.worker.subtitle(company)} />
      <div className={`${COLUMN} flex flex-col gap-7 pb-8 sm:pb-10`}>
        {/* Refonte « Nette » (lot 46, ADR 0315) : chantiers à gauche, rendez-vous à droite. */}
        <div
          className={`grid items-start gap-6 ${day ? "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : "xl:grid-cols-[minmax(0,1fr)_23.75rem]"}`}
        >
          {day && <div className="flex min-w-0 flex-col gap-4 lg:gap-6">{day}</div>}
          <Section title={t.worker.chantiers}>
            {chantiers.length === 0 ? (
              <p className="rounded-card border border-border bg-surface px-6 py-10 text-center text-sm text-muted-foreground shadow-card">
                {t.worker.empty}
              </p>
            ) : (
              <div className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
                <ChantierRows rows={chantiers} now={now} can={() => false} />
              </div>
            )}
          </Section>
          {!day && (
            <UpcomingSection appointments={appointments} base="/pro" agendaHref="/pro/agenda" />
          )}
        </div>
      </div>
    </main>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  /** Lien à droite du titre (« Voir l'agenda »). */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
