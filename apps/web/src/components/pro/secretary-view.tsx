import {
  secretaryLineState,
  secretaryVoice,
  secretaryWords,
  type SecretaryCallRow,
  type SecretaryLine,
  type VoiceGauge,
} from "@menao/core";
import { AlertCircle, ArrowLeft, Check, Phone, Play, Settings } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { ExampleLock } from "@/components/pro/examples";
import { VoiceAvatar } from "@/components/pro/secretary-voice-avatar";
import {
  SecretaryDuties,
  SecretaryDutyChips,
  SecretaryWeek,
  secretaryDutyRules,
} from "@/components/pro/secretary-calls";
import { SecretaryInbox } from "@/components/pro/secretary-inbox";
import {
  SecretaryPauseButton,
  SecretarySettingsForm,
  SecretaryTestCall,
} from "@/components/pro/secretary-forms";
import { sheetCard } from "@/components/pro/sheet";
import { fr } from "@/i18n/fr";
import { firstOfMonth, formatPhone } from "@/lib/format";

const t = fr.pro.secretaryPage;
const ts = fr.pro.onboarding.plans.secretary;
const b = t.board;
const tl = t.line;
const verifiedDay = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});

export type SecretaryViewName = "a-traiter" | "traites" | "tous" | "reglages";

/** Vue lue dans `?vue=`. */
export function secretaryViewName(vue: string | string[] | null | undefined): SecretaryViewName {
  if (vue === "reglages" || vue === "tous" || vue === "traites") return vue;
  return "a-traiter";
}

/**
 * Rubrique « Secrétaire » (ADR 0244), refonte « Nette » (ADR 0249), puis lot 103 (F-247,
 * ADR 0445) : la secrétaire avec son initiale et son état, trois chiffres en cartes, les appels
 * en cartes (urgent en rouge, rendez-vous en rose comme dans l'agenda) et, à droite, « Ce que
 * Manon sait faire » et « Entendre Manon ». Fiche d'appel (F-276, ADR 0472) : les chiffres de la
 * semaine, les appels en cartes (À traiter ou Tous les appels, maquette « Ma secrétaire ») et
 * « Ce qu'elle fait pour vous ». V2 (F-280, maquette « V2 simplifiée ») : un interrupteur et un
 * bouton « Réglages » en haut, les chiffres sur une ligne, ce qu'elle fait en pastilles, puis la
 * boîte de réception ; la ligne, l'essai et le détail des règles passent dans les réglages.
 */
export function SecretaryView({
  view,
  name,
  company,
  gauge,
  topUps,
  settings,
  hours,
  artisanId,
  todo,
  all,
  week,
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
    /** Lot 4 (F-277, ADR 0473) ; absents dans les exemples (activés par défaut). */
    greeting?: string | null;
    transfer_urgent?: boolean;
    urgent_phone?: string | null;
    sms_caller?: boolean;
    screen_spam?: boolean;
    announce_closed?: boolean;
    /** F-279 : nom écrit comme il se prononce (voix seulement). */
    spoken_name?: string | null;
  } | null;
  hours: boolean;
  /** Artisan : lien de la demande proposée au client (« Créer la demande »). */
  artisanId: string;
  /** Appels à traiter, puis tous les appels (F-276). */
  todo: SecretaryCallRow[];
  all: SecretaryCallRow[];
  /** Chiffres de la semaine (`my_secretary_week`). */
  week: { appels: number; rendez_vous: number; demarchages: number };
  /** Ligne renvoyée (F-275, ADR 0471) ; absente dans les exemples. */
  line?: SecretaryLine;
  /** Racine des liens : `/pro`, ou les pages d'exemples (ADR 0364). */
  base?: string;
  /** Exemple : boutons visibles mais inactifs. */
  example?: boolean;
}) {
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
  const rules = secretaryDutyRules({
    il: words.il,
    Il: words.Il,
    settings: {
      canBook,
      transferUrgent: settings?.transfer_urgent ?? true,
      smsCaller: settings?.sms_caller ?? true,
      screenSpam: settings?.screen_spam ?? true,
      announceClosed: settings?.announce_closed ?? true,
    },
    hours,
    visit,
    screened: week.demarchages,
  });
  const home = `${base}/secretaire`;
  const settingsHref = `${home}?vue=reglages`;
  const brancher = `${base}/secretaire/brancher`;
  const darkPill =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-pill bg-foreground px-[1.125rem] text-sm font-semibold text-background hover:opacity-90 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
  const outlinePill =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
        {/* V2 (F-280) : la secrétaire, son état, l'interrupteur et un seul bouton « Réglages ». */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span aria-hidden="true" className="relative flex size-14 shrink-0">
              {/* F-273 : l'avatar de la voix choisie remplace l'initiale. */}
              <VoiceAvatar voice={voice} className="size-14" />
              <span
                className={`absolute right-0 bottom-0 size-3.5 rounded-full border-[3px] border-background ${paused || linePaused ? "bg-danger" : "bg-[#22c55e]"}`}
              />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              {/* F-275 (maquette « Main ») : la voix répond pour vous, et son état sur la ligne. */}
              <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2rem]">
                {tl.headTitle(voice.name)}
              </h1>
              <p className="max-w-xl text-sm text-label">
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
          <div className="flex flex-wrap items-center gap-2">
            {line && !example && <SecretaryPauseButton paused={linePaused} name={voice.name} />}
            {view === "reglages" ? (
              <Link href={home as Route} className={outlinePill}>
                <ArrowLeft aria-hidden="true" className="size-4" />
                {tl.backToCalls}
              </Link>
            ) : (
              <Link href={settingsHref as Route} className={darkPill}>
                <Settings aria-hidden="true" className="size-4" />
                {tl.settingsButton}
              </Link>
            )}
          </div>
        </div>

        {/* Bandeau seulement quand la ligne demande une action (vérifier ou brancher). */}
        {line && !example && !linePaused && lineState !== "verifiee" && view !== "reglages" && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-3 rounded-2xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm"
          >
            <AlertCircle aria-hidden="true" className="size-[1.125rem] shrink-0 text-warning" />
            <span className="min-w-0 flex-[1_1_16rem]">
              <strong>{lineState === "attente" ? tl.bannerWaitingTitle : tl.bannerOffTitle}</strong>{" "}
              {lineState === "attente"
                ? tl.bannerWaitingText(words.il)
                : tl.bannerOffText(words.il)}
            </span>
            <Link
              href={(lineState === "attente" ? `${brancher}?verifier=1` : brancher) as Route}
              className="font-semibold underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {lineState === "attente" ? tl.bannerWaitingAction : tl.connect}
            </Link>
          </div>
        )}

        {view === "reglages" ? (
          <div className="grid items-start gap-[1.125rem] lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <section className={sheetCard}>
              <h2 className="text-lg">{ts.settingsTitle}</h2>
              {!hours && <p className="text-sm text-warning">{ts.noHours(words.il)}</p>}
              <ExampleLock locked={example} note>
                <SecretarySettingsForm
                  settings={{
                    displayName: settings?.display_name ?? null,
                    canBook,
                    visitMinutes: settings?.visit_minutes ?? 60,
                    instructions: settings?.instructions ?? null,
                    voice: voice.key,
                    greeting: settings?.greeting ?? null,
                    transferUrgent: settings?.transfer_urgent ?? true,
                    urgentPhone: settings?.urgent_phone ?? null,
                    smsCaller: settings?.sms_caller ?? true,
                    screenSpam: settings?.screen_spam ?? true,
                    announceClosed: settings?.announce_closed ?? true,
                    spokenName: settings?.spoken_name ?? null,
                  }}
                  fallbackName={company}
                  forwardLine={line?.line ?? null}
                />
              </ExampleLock>
            </section>
            <aside className="flex flex-col gap-4">
              <LineCard line={line} base={base} example={example} Il={words.Il} />
              <section
                id="entendre"
                aria-labelledby="entendre-titre"
                className="flex flex-col gap-3 rounded-card border border-border bg-surface px-[1.125rem] py-4 shadow-card"
              >
                <div className="flex items-center gap-3.5">
                  <span
                    aria-hidden="true"
                    className="flex size-[2.875rem] shrink-0 items-center justify-center rounded-[0.9rem] bg-background text-label"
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
              {/* F-277 (ADR 0473) : ce qu'elle fait, d'après ses réglages réels. */}
              <SecretaryDuties
                il={words.il}
                rules={rules}
                instructions={settings?.instructions ?? null}
              />
            </aside>
          </div>
        ) : (
          <>
            <SecretaryWeek week={week} gauge={gauge} recharge={topUps && !example} />
            <SecretaryDutyChips il={words.il} rules={rules} settingsHref={settingsHref} />
            <SecretaryInbox
              key={view}
              view={view}
              todo={todo}
              all={all}
              artisanId={artisanId}
              company={company}
              base={base}
              example={example}
            />
          </>
        )}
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
                {tl.verifiedOn(firstOfMonth(verifiedDay.format(new Date(line.verifiedAt))))}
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
