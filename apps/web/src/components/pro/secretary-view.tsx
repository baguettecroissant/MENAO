import {
  secretaryFigures,
  secretaryLineState,
  secretaryVoice,
  secretaryWords,
  type SecretaryLine,
  type VoiceGauge,
} from "@menao/core";
import { CalendarCheck, CalendarDays, Check, Phone, Play, Siren } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/empty-state";
import { ExampleLock } from "@/components/pro/examples";
import { ListFilters } from "@/components/list-kit";
import { initialsOf, toneOf } from "@/components/pro/initials";
import { VoiceAvatar } from "@/components/pro/secretary-voice-avatar";
import { Ring } from "@/components/pro/live/live-kit";
import type { SecretaryMessage } from "@/components/pro/secretary-message";
import {
  SecretaryMessageToggle,
  SecretaryPauseButton,
  SecretarySettingsForm,
  SecretaryTestCall,
} from "@/components/pro/secretary-forms";
import { SheetChip, sheetCard } from "@/components/pro/sheet";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayTimeInline, formatPhone } from "@/lib/format";

const t = fr.pro.secretaryPage;
const ts = fr.pro.onboarding.plans.secretary;
const b = t.board;
const tl = t.line;
const verifiedDay = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});
const parisDay = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });

export type SecretaryViewName = "a-traiter" | "traites" | "reglages";

/**
 * Rubrique « Secrétaire » (ADR 0244), refonte « Nette » (ADR 0249), puis lot 103 (F-247,
 * ADR 0445) : la secrétaire avec son initiale et son état, trois chiffres en cartes, les appels
 * en cartes (urgent en rouge, rendez-vous en rose comme dans l'agenda) et, à droite, « Ce que
 * Manon sait faire » et « Entendre Manon ».
 */
export function SecretaryView({
  view,
  name,
  company,
  gauge,
  topUps,
  settings,
  hours,
  todo,
  done,
  month,
  line,
  base = "/pro",
  example = false,
}: {
  view: SecretaryViewName;
  name: string;
  company: string;
  gauge: VoiceGauge;
  /** Lien « Recharger » (patron, recharges incluses). */
  topUps: boolean;
  settings: {
    display_name: string | null;
    can_book: boolean;
    visit_minutes: number;
    instructions: string | null;
    /** Voix choisie (F-273, ADR 0469). */
    voice: string;
  } | null;
  hours: boolean;
  todo: SecretaryMessage[];
  done: SecretaryMessage[];
  /** Appels du mois (kind, created_at). */
  month: { kind: string; created_at: string }[];
  /** Ligne renvoyée (F-275, ADR 0471) ; absente dans les exemples. */
  line?: SecretaryLine;
  /** Racine des liens : `/pro`, ou les pages d'exemples (ADR 0364). */
  base?: string;
  /** Exemple : boutons visibles mais inactifs. */
  example?: boolean;
}) {
  const toHandle = todo;
  const handled = done;
  const now = new Date();
  const figures = secretaryFigures(toHandle, month, now);
  const totalMinutes = gauge.includedMinutes + gauge.topUpMinutes;
  const rows = view === "traites" ? handled : toHandle;

  const canBook = settings?.can_book ?? true;
  const visit = (ts.visitChoices[settings?.visit_minutes ?? 60] ?? "").replace(/^1 heure$/, "1 h");
  const paused = gauge.level === "epuise";
  // Pause choisie par l'artisan (F-275) : pastille rouge et phrase d'explication.
  const linePaused = line?.paused ?? false;
  const lineState = line ? secretaryLineState(line) : "non_branchee";
  // Prénom choisi par l'artisan ; sans prénom, « votre secrétaire » dans les phrases.
  const who = settings?.display_name?.trim() || b.generic;
  // Voix choisie (F-273) : les phrases s'accordent à son genre (« Elle »/« Il », « la »/« le »).
  const voice = secretaryVoice(settings?.voice);
  const words = secretaryWords(voice.key);
  const button =
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
        {/* Lot 103 (F-247, ADR 0445) : la secrétaire a un visage, les réglages passent en bouton. */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span aria-hidden="true" className="relative flex size-16 shrink-0">
              {/* F-273 : l'avatar de la voix choisie remplace l'initiale. */}
              <VoiceAvatar voice={voice} className="size-16" />
              <span
                className={`absolute right-0 bottom-0.5 size-4 rounded-full border-[3px] border-background ${paused || linePaused ? "bg-danger" : "bg-[#22c55e]"}`}
              />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              {/* F-275 (maquette « Main ») : la voix répond pour vous, et son état sur la ligne. */}
              <h1 className="text-[2rem] leading-[1.05] sm:text-[2.375rem]">
                {tl.headTitle(voice.name)}
              </h1>
              <p className="max-w-xl text-[0.9375rem] text-label">
                {!line
                  ? t.lead(name)
                  : linePaused
                    ? tl.statusPaused(words.il)
                    : lineState === "verifiee" && line.mode
                      ? tl.statusOn(line.mode, voice.tone)
                      : lineState === "attente"
                        ? tl.statusWaiting
                        : tl.statusOff(words.il)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <a href="#entendre" className={button}>
              <Phone aria-hidden="true" className="size-4" />
              {tl.tryCall}
            </a>
            {line && !example && <SecretaryPauseButton paused={linePaused} />}
          </div>
        </div>

        <dl aria-label={t.figuresLabel} className="grid gap-3.5 sm:grid-cols-3">
          <Figure
            label={t.toHandle}
            value={String(figures.toHandle)}
            hint={t.toHandleHint(figures.urgent)}
            danger={figures.toHandle > 0}
            visual={
              <span
                aria-hidden="true"
                className="flex size-[2.875rem] shrink-0 items-center justify-center rounded-[0.9rem] bg-danger-soft text-danger"
              >
                <Siren className="size-[1.375rem]" />
              </span>
            }
          />
          <Figure
            label={t.monthAppointments}
            value={String(figures.monthAppointments)}
            hint={t.monthAppointmentsHint}
            visual={
              <span
                aria-hidden="true"
                className="flex size-[2.875rem] shrink-0 items-center justify-center rounded-[0.9rem] bg-[#fce7f3] text-[#db2777]"
              >
                <CalendarDays className="size-[1.375rem]" />
              </span>
            }
          />
          {totalMinutes > 0 ? (
            <Figure
              label={b.minutesLeft}
              value={b.minutesValue(gauge.remainingMinutes)}
              hint={paused ? t.noMinutes(words.il) : b.minutesOf(totalMinutes)}
              danger={paused}
              visual={
                <Ring
                  share={gauge.remainingMinutes / totalMinutes}
                  color={
                    gauge.level === "ok"
                      ? "#db2777"
                      : gauge.level === "alerte"
                        ? "var(--color-warning)"
                        : "var(--color-danger)"
                  }
                  size={46}
                  stroke={5}
                />
              }
              extra={
                topUps && !example ? (
                  <TextLink href="/pro/onboarding/formule" className="text-[0.8125rem]">
                    {t.recharge}
                  </TextLink>
                ) : null
              }
            />
          ) : (
            <Figure
              label={t.monthCalls}
              value={String(figures.monthCalls)}
              hint={t.monthCallsHint}
              visual={
                <span
                  aria-hidden="true"
                  className="flex size-[2.875rem] shrink-0 items-center justify-center rounded-[0.9rem] bg-[#fce7f3] text-[#db2777]"
                >
                  <Phone className="size-[1.375rem]" />
                </span>
              }
            />
          )}
        </dl>

        <ListFilters
          label={t.filters}
          items={[
            {
              href: `${base}/secretaire`,
              label: t.todo,
              detail: toHandle.length > 0 ? String(toHandle.length) : undefined,
              tone: toHandle.some((m) => m.urgent) ? "danger" : "primary",
              active: view === "a-traiter",
            },
            {
              href: `${base}/secretaire?vue=traites`,
              label: t.history,
              detail: handled.length > 0 ? String(handled.length) : undefined,
              active: view === "traites",
            },
            {
              href: `${base}/secretaire?vue=reglages`,
              label: t.settings,
              active: view === "reglages",
            },
          ]}
        />

        <div className="grid items-start gap-[1.125rem] lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3.5">
            {view === "reglages" ? (
              <section className={sheetCard}>
                <h2 className="text-lg">{ts.settingsTitle}</h2>
                {!hours && <p className="text-sm text-warning">{ts.noHours(words.il)}</p>}
                <ExampleLock locked={example} note>
                  <SecretarySettingsForm
                    displayName={settings?.display_name ?? null}
                    fallbackName={company}
                    canBook={canBook}
                    visitMinutes={settings?.visit_minutes ?? 60}
                    instructions={settings?.instructions ?? null}
                    voice={voice.key}
                  />
                </ExampleLock>
              </section>
            ) : rows.length === 0 ? (
              <EmptyState illustration="messages">
                {view === "traites" ? t.historyEmpty : t.todoEmpty}
              </EmptyState>
            ) : (
              <ul
                aria-label={view === "traites" ? t.history : t.todo}
                className="flex flex-col gap-3.5"
              >
                {rows.map((m) => (
                  <CallCard key={m.id} message={m} base={base} example={example} visit={visit} />
                ))}
              </ul>
            )}
          </div>
          <aside className="flex flex-col gap-4">
            <LineCard line={line} base={base} example={example} Il={words.Il} />
            <section
              aria-labelledby="secretaire-carte"
              className="flex flex-col rounded-card border border-border bg-surface px-[1.125rem] pt-[1.125rem] pb-4 shadow-card"
            >
              <div className="flex items-center justify-between gap-3 pb-2">
                <h2 id="secretaire-carte" className="font-sans text-[0.97rem] font-semibold">
                  {b.canDo(who)}
                </h2>
                <Link
                  href={`${base}/secretaire?vue=reglages` as Route}
                  className="text-[0.8125rem] font-semibold text-primary-strong hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {b.edit}
                </Link>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 pb-2.5 text-[0.8125rem] font-semibold ${paused ? "text-danger" : "text-success"}`}
              >
                <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                {paused ? t.paused : t.answering}
              </span>
              <dl className="flex flex-col">
                <Setting label={b.displayName}>{name}</Setting>
                <Setting label={b.voice}>
                  <span className="inline-flex items-center gap-2">
                    <VoiceAvatar voice={voice} className="size-6" />
                    {b.voiceValue(voice.name, voice.tone)}
                  </span>
                </Setting>
                <Setting label={t.booking}>{canBook ? t.bookingYes(visit) : t.bookingNo}</Setting>
                <Setting label={t.hoursRow}>
                  {hours ? (
                    t.hoursSet
                  ) : (
                    <TextLink href={`${base}/agenda/disponibilites#horaires` as Route}>
                      {t.hoursMissing}
                    </TextLink>
                  )}
                </Setting>
                <div className="flex flex-col gap-1.5 border-t border-border pt-2.5">
                  <dt className="text-sm text-label">{b.instructions}</dt>
                  <dd className="rounded-[0.875rem] bg-background px-3 py-2.5 text-[0.84rem] leading-snug">
                    {settings?.instructions?.trim()
                      ? `« ${settings.instructions.trim()} »`
                      : t.noInstructions}
                  </dd>
                </div>
              </dl>
            </section>
            <section
              id="entendre"
              aria-labelledby="entendre-titre"
              className="flex scroll-mt-24 flex-col gap-3 rounded-card border border-[#fbcfe8] bg-[linear-gradient(135deg,#fdf2f8,#f3efff)] px-[1.125rem] py-4"
            >
              <div className="flex items-center gap-3.5">
                <span
                  aria-hidden="true"
                  className="flex size-[2.875rem] shrink-0 items-center justify-center rounded-[0.9rem] bg-[#fce7f3] text-[#db2777]"
                >
                  <Play className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <h2 id="entendre-titre" className="font-sans text-[0.95rem] font-semibold">
                    {b.hearTitle(who)}
                  </h2>
                  <span className="text-[0.8125rem] text-label">{b.hearHint(words.le)}</span>
                </span>
              </div>
              <ExampleLock locked={example}>
                <SecretaryTestCall soft={b.tryShort} />
              </ExampleLock>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}

/**
 * Carte sombre « Votre ligne » (F-275, ADR 0471, maquette « Main ») : la ligne renvoyée, son état
 * (vérifiée, en attente, pas branchée), le mode, puis les liens vers « Brancher ma ligne ».
 */
function LineCard({
  line,
  base,
  example,
  Il,
}: {
  line?: SecretaryLine;
  base: string;
  example: boolean;
  Il: string;
}) {
  const state = line ? secretaryLineState(line) : "non_branchee";
  const href = `${base}/secretaire/brancher`;
  const link =
    "text-sm font-semibold text-primary-foreground underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none";
  return (
    <section
      aria-labelledby="secretaire-ligne"
      className="flex flex-col gap-3 rounded-[1.5rem] bg-foreground p-[1.375rem] text-primary-foreground"
    >
      <h2 id="secretaire-ligne" className="text-lg font-extrabold">
        {tl.cardTitle}
      </h2>
      {line?.line && state !== "non_branchee" ? (
        <>
          <p className="text-[1.375rem] font-bold tracking-[0.02em] tabular-nums">
            {formatPhone(line.line)}
          </p>
          <p className="flex items-center gap-2 text-sm text-primary-soft">
            {state === "verifiee" && line.verifiedAt ? (
              <>
                <Check aria-hidden="true" strokeWidth={3} className="size-4 text-[#22c55e]" />
                {tl.verifiedOn(verifiedDay.format(new Date(line.verifiedAt)))}
              </>
            ) : (
              <>
                <span aria-hidden="true" className="size-2 rounded-full bg-warning-soft" />
                {tl.waiting}
              </>
            )}
          </p>
          {line.mode && (
            <p className="text-sm leading-normal text-primary-soft">{tl.modeText(line.mode, Il)}</p>
          )}
          {!example && (
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {state === "attente" && (
                <Link href={`${href}?verifier=1` as Route} className={link}>
                  {tl.verify}
                </Link>
              )}
              <Link href={href as Route} className={link}>
                {tl.change}
              </Link>
              <Link href={`${href}?debrancher=1` as Route} className={link}>
                {tl.disconnect}
              </Link>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="text-[1.375rem] font-bold">{tl.notConnected}</p>
          <p className="text-sm leading-normal text-primary-soft">{tl.offText(Il)}</p>
          {!example && (
            <Link
              href={href as Route}
              className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-pill bg-primary px-[1.125rem] text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
            >
              <Phone aria-hidden="true" className="size-4" />
              {tl.connect}
            </Link>
          )}
        </>
      )}
    </section>
  );
}

function Figure({
  label,
  value,
  hint,
  visual,
  danger = false,
  extra,
}: {
  label: string;
  value: string;
  hint: string;
  visual: ReactNode;
  danger?: boolean;
  extra?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3.5 rounded-card border border-border bg-surface px-[1.125rem] py-4 shadow-card">
      {visual}
      <div className="flex min-w-0 flex-1 flex-col">
        <dt className="order-2 text-[0.8125rem] font-semibold text-label">{label}</dt>
        <dd
          className={`order-1 font-display text-[1.75rem] leading-tight font-extrabold tabular-nums ${danger ? "text-danger" : ""}`}
        >
          {value}
        </dd>
        <dd className="order-3 flex flex-wrap items-baseline gap-x-2 text-[0.78rem] text-muted-foreground">
          {hint}
          {extra}
        </dd>
      </div>
    </div>
  );
}

function Setting({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-t border-border py-2.5 text-sm">
      <dt className="text-label">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  );
}

/**
 * Un appel en carte (lot 103) : initiales du client, ville et heure, urgent en rouge (liseré et
 * pastille), rendez-vous en rose comme dans l'agenda, le mot du client en grand, puis
 * « Appeler », « Voir dans l'agenda » et « Marquer comme traité ».
 */
function CallCard({
  message: m,
  base,
  example,
  visit,
}: {
  message: SecretaryMessage;
  base: string;
  example: boolean;
  visit: string;
}) {
  const appointment = m.kind === "rendez_vous" && m.appointment_at ? m.appointment_at : null;
  const tone = toneOf(m.caller_name);
  return (
    <li
      className={`relative flex flex-col gap-3 overflow-hidden rounded-card border border-border bg-surface p-[1.125rem] shadow-card ${m.done_at ? "opacity-75" : ""}`}
    >
      {m.urgent && !m.done_at && (
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-danger" />
      )}
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-[0.95rem] font-bold"
          style={{ color: tone.fg, backgroundColor: tone.bg }}
        >
          {initialsOf(m.caller_name)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[0.97rem] font-bold">{m.caller_name}</span>
          <span className="text-[0.8125rem] text-muted-foreground">
            {[m.city, formatDayTimeInline(m.created_at)].filter(Boolean).join(" · ")}
          </span>
        </div>
        <span className="flex flex-wrap justify-end gap-1.5">
          {m.urgent && (
            <SheetChip tone="danger" dot>
              {ts.urgent}
            </SheetChip>
          )}
          {appointment ? (
            <span className="inline-flex items-center gap-1.5 rounded-chip bg-[#fce7f3] px-2.5 py-1 text-xs font-bold whitespace-nowrap text-[#db2777]">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
              {b.rdvTag}
            </span>
          ) : (
            <SheetChip tone="neutral" dot>
              {b.callBackTag}
            </SheetChip>
          )}
        </span>
      </div>
      <p className="flex gap-2.5 text-[0.9375rem] leading-relaxed">
        <span aria-hidden="true" className="w-[3px] shrink-0 rounded-sm bg-[#db2777]/40" />
        <span>« {m.reason} »</span>
      </p>
      {appointment && (
        <p className="flex items-center gap-2.5 rounded-[0.875rem] bg-[#fce7f3] px-3 py-2.5 text-sm">
          <CalendarCheck aria-hidden="true" className="size-[1.0625rem] shrink-0 text-[#db2777]" />
          <span>
            <b>{t.rdvTaken(formatDayTimeInline(appointment))}</b>
            {visit && <span className="text-label"> · {b.visitAdded(visit)}</span>}
          </span>
        </p>
      )}
      <ExampleLock locked={example}>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`tel:${m.caller_phone}`}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-pill px-4 text-sm font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
              appointment
                ? "border border-border-strong bg-surface hover:bg-background"
                : "bg-primary text-primary-foreground hover:bg-primary-strong"
            }`}
          >
            <Phone aria-hidden="true" className="size-4" />
            {ts.call} {formatPhone(m.caller_phone)}
          </a>
          {appointment && (
            <Link
              href={`${base}/agenda?semaine=${parisDay.format(new Date(appointment))}` as Route}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
            >
              <CalendarDays aria-hidden="true" className="size-4" />
              {t.seeAgenda}
            </Link>
          )}
          <span className="sm:ml-auto">
            <SecretaryMessageToggle id={m.id} done={Boolean(m.done_at)} />
          </span>
        </div>
      </ExampleLock>
    </li>
  );
}
