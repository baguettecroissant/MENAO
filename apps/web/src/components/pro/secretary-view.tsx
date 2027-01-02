import {
  secretaryLineState,
  secretarySetup,
  secretaryStatus,
  secretaryVoice,
  secretaryWords,
  type HoursRange,
  type SecretaryCallRow,
  type SecretaryLine,
  type SecretaryStatus,
  type VoiceGauge,
} from "@menao/core";
import { ArrowLeft, Check, Phone, Play, Settings } from "lucide-react";
import Link from "next/link";
import { ExampleLock } from "@/components/pro/examples";
import { VoiceAvatar } from "@/components/pro/secretary-voice-avatar";
import {
  SecretaryDutyChips,
  SecretaryWeek,
  secretaryDutyRules,
} from "@/components/pro/secretary-calls";
import { SecretaryPauseButton, SecretaryTestCall } from "@/components/pro/secretary-forms";
import { SecretaryInbox } from "@/components/pro/secretary-inbox";
import { SecretarySettings } from "@/components/pro/secretary-settings";
import { SecretarySetupCard } from "@/components/pro/secretary-setup";
import { fr } from "@/i18n/fr";
import type { CallLink, KnownCaller, SecretaryExtras } from "@/lib/artisan/secretary-people";
import { firstOfMonth, formatPhone } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.secretaryPage;
const ts = fr.pro.onboarding.plans.secretary;
const b = t.board;
const tl = t.line;
const verifiedDay = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});

/** Pastille de l'avatar : verte seulement quand elle répond vraiment (F-424). */
const STATUS_DOTS: Record<SecretaryStatus, string> = {
  en_service: "bg-[#22c55e]",
  attente: "bg-warning",
  non_branchee: "bg-border-strong",
  pause: "bg-danger",
};
const NO_LINE: SecretaryLine = {
  line: null,
  mode: null,
  target: null,
  verifiedAt: null,
  paused: false,
};

export type SecretaryViewName = "a-traiter" | "traites" | "tous" | "reglages";

const visitChoice = (minutes: number | undefined) =>
  minutes === 30 || minutes === 90 || minutes === 120 ? minutes : 60;

/** Vue lue dans `?vue=`. */
export function secretaryViewName(vue: string | string[] | null | undefined): SecretaryViewName {
  if (vue === "reglages" || vue === "tous" || vue === "traites") return vue;
  return "a-traiter";
}

/**
 * Rubrique « Appels » (ADR 0244, renommée par la F-459, ADR 0623), refonte « Nette » (ADR 0249), puis lot 103 (F-247,
 * ADR 0445) : la secrétaire avec son initiale et son état, trois chiffres en cartes, les appels
 * en cartes (urgent en rouge, rendez-vous en rose comme dans l'agenda) et, à droite, « Ce que
 * Manon sait faire » et « Entendre Manon ». Fiche d'appel (F-276, ADR 0472) : les chiffres de la
 * semaine, les appels en cartes (À traiter ou Tous les appels, maquette « Ma secrétaire ») et
 * « Ce qu'elle fait pour vous ». V2 (F-280, maquette « V2 simplifiée ») : un interrupteur et un
 * bouton « Réglages » en haut, les chiffres sur une ligne, ce qu'elle fait en pastilles, puis la
 * boîte de réception ; la ligne et l'essai passent dans les réglages. F-424 (ADR 0592) : ce qu'il
 * reste à faire pour qu'elle réponde vient d'abord, et l'état ne dit « en service » que si c'est vrai.
 */
export function SecretaryView({
  view,
  company,
  gauge,
  topUps,
  settings,
  hours,
  trades = [],
  todo,
  all,
  week,
  line,
  callers = {},
  links = {},
  extras = null,
  patron = true,
  base = "/pro",
  example = false,
}: {
  view: SecretaryViewName;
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
  hours: HoursRange[];
  /** Métiers, pour les consignes à cocher. */
  trades?: string[];
  /** Appels à traiter, puis tous les appels (F-276). */
  todo: SecretaryCallRow[];
  all: SecretaryCallRow[];
  /** Chiffres de la semaine (`my_secretary_week`). */
  week: { appels: number; rendez_vous: number; demarchages: number };
  /** Ligne renvoyée (F-275, ADR 0471) ; absente dans les exemples. */
  line?: SecretaryLine;
  /** Clients reconnus, et ce qui est né de chaque appel (F-424). */
  callers?: Record<string, KnownCaller>;
  links?: Record<string, CallLink>;
  /** Réglages récents ; null tant que la base ne les a pas. */
  extras?: SecretaryExtras;
  /** Devis et carnet : le patron seulement. */
  patron?: boolean;
  /** Racine des liens : `/pro`, ou les pages d'exemples (ADR 0364). */
  base?: string;
  /** Exemple : boutons visibles mais inactifs. */
  example?: boolean;
}) {
  const canBook = settings?.can_book ?? true;
  const visit = (ts.visitChoices[settings?.visit_minutes ?? 60] ?? "").replace(/^1 heure$/, "1 h");
  // Les exemples montrent une secrétaire en service, sans ligne.
  const status: SecretaryStatus = line ? secretaryStatus(line) : "en_service";
  const setup = secretarySetup({ hours: hours.length > 0, line: line ?? NO_LINE });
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
    hours: hours.length > 0,
    visit,
    screened: week.demarchages,
  });
  const home = `${base}/secretaire`;
  const settingsHref = `${home}?vue=reglages`;
  const darkPill =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-pill bg-ink px-[1.125rem] text-sm font-semibold text-background hover:opacity-90 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
  const outlinePill =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
        {/* V2 (F-280) : la secrétaire, son état, l'interrupteur et un seul bouton « Réglages ». */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-4 sm:gap-4">
          <div className="flex min-w-0 flex-1 basis-52 items-center gap-3 sm:gap-4">
            <span aria-hidden="true" className="relative flex size-14 shrink-0">
              {/* F-273 : l'avatar de la voix choisie remplace l'initiale. */}
              <VoiceAvatar voice={voice} className="size-14" />
              <span
                className={`absolute right-0 bottom-0 size-3.5 rounded-full border-[3px] border-background ${STATUS_DOTS[status]}`}
              />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2rem]">{t.title}</h1>
              <p className="max-w-xl text-sm text-label">
                {!line
                  ? t.lead(voice.name)
                  : status === "pause"
                    ? tl.statusPaused(voice.name, words.il)
                    : status === "en_service" && line.mode
                      ? tl.statusOn(voice.name, line.mode)
                      : status === "attente"
                        ? tl.statusWaiting
                        : tl.statusOff(voice.name, words.il)}
              </p>
              {line && gauge.level === "epuise" && (
                <p className="max-w-xl text-sm font-medium text-warning">{t.noMinutes(words.il)}</p>
              )}
            </div>
          </div>
          {/* Téléphone (F-456) : sous le rond du compte, posé en haut à droite. */}
          <div className="flex flex-wrap items-center gap-2 max-lg:mt-10 max-lg:self-end">
            {/* Rien à mettre en pause tant que la ligne n'est pas branchée. */}
            {line && !example && status !== "non_branchee" && (
              <SecretaryPauseButton paused={line.paused} name={voice.name} />
            )}
            {view === "reglages" ? (
              <Link href={home as AnyRoute} className={`${outlinePill} max-sm:w-11 max-sm:!px-0`}>
                <ArrowLeft aria-hidden="true" className="size-4" />
                <span className="max-sm:sr-only">{tl.backToCalls}</span>
              </Link>
            ) : (
              // Sur téléphone, l'icône seule : elle tient à côté du nom.
              <Link
                href={settingsHref as AnyRoute}
                className={`${darkPill} max-sm:w-11 max-sm:!px-0`}
              >
                <Settings aria-hidden="true" className="size-4 max-sm:size-5" />
                <span className="max-sm:sr-only">{tl.settingsButton}</span>
              </Link>
            )}
          </div>
        </div>

        {line && !example && status !== "pause" && setup.next && view !== "reglages" && (
          <SecretarySetupCard
            steps={setup.steps}
            next={setup.next}
            name={voice.name}
            il={words.il}
            la={words.le}
            available={line.target !== null}
            base={base}
          />
        )}

        {view === "reglages" ? (
          <div className="grid grid-cols-1 items-start gap-[1.125rem] lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            {/* Sur téléphone, la ligne et l'essai d'abord : c'est ce qu'on vient vérifier. */}
            <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:order-last">
              <LineCard line={line} base={base} example={example} Il={words.Il} />
              <section
                id="entendre"
                aria-labelledby="entendre-titre"
                className="flex scroll-mt-24 flex-wrap items-center gap-3.5 rounded-[1.5rem] bg-surface p-5 shadow-card"
              >
                <span
                  aria-hidden="true"
                  className="flex size-[2.875rem] shrink-0 items-center justify-center rounded-[0.9rem] bg-background text-label"
                >
                  <Play className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <h2 id="entendre-titre" className="font-sans text-[0.95rem] font-semibold">
                    {b.hearTitle(voice.name)}
                  </h2>
                  <span className="text-[0.8125rem] text-label">{b.hearHint(words.le)}</span>
                </span>
                <ExampleLock locked={example}>
                  <SecretaryTestCall name={voice.name} label={b.tryShort} />
                </ExampleLock>
              </section>
            </aside>
            <section aria-labelledby="secretaire-reglages" className="flex min-w-0 flex-col gap-1">
              <h2 id="secretaire-reglages" className="text-lg font-extrabold">
                {ts.settingsTitle(voice.name)}
              </h2>
              <ExampleLock locked={example} note>
                <SecretarySettings
                  settings={{
                    displayName: settings?.display_name ?? "",
                    canBook,
                    visitMinutes: visitChoice(settings?.visit_minutes),
                    instructions: settings?.instructions ?? "",
                    voice: voice.key,
                    greeting: settings?.greeting ?? null,
                    spokenName: settings?.spoken_name ?? "",
                    transferUrgent: settings?.transfer_urgent ?? true,
                    transferNight: extras?.transferNight,
                    urgentPhone: settings?.urgent_phone ? formatPhone(settings.urgent_phone) : "",
                    smsCaller: settings?.sms_caller ?? true,
                    screenSpam: settings?.screen_spam ?? true,
                    announceClosed: settings?.announce_closed ?? true,
                  }}
                  extras={extras}
                  company={company}
                  hours={hours}
                  trades={trades}
                  forwardLine={line?.line ?? null}
                  base={base}
                />
              </ExampleLock>
            </section>
          </div>
        ) : (
          <>
            {/* Les appels d'abord (F-454) : c'est pour eux qu'on ouvre la page. */}
            <SecretaryInbox
              key={view}
              view={view}
              todo={todo}
              all={all}
              callers={callers}
              links={links}
              context={{
                company,
                base,
                patron,
                visitMinutes: settings?.visit_minutes ?? 60,
                canBook: extras !== null,
              }}
              example={example}
            />
            <SecretaryWeek week={week} gauge={gauge} recharge={topUps && !example} />
            <SecretaryDutyChips il={words.il} rules={rules} settingsHref={settingsHref} />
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
      className="flex flex-col gap-3 rounded-[1.5rem] bg-ink p-[1.375rem] text-primary-foreground"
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
                <Link href={`${href}?verifier=1` as AnyRoute} className={link}>
                  {tl.verify}
                </Link>
              )}
              <Link href={href as AnyRoute} className={link}>
                {tl.change}
              </Link>
              <Link href={`${href}?debrancher=1` as AnyRoute} className={link}>
                {tl.disconnect}
              </Link>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="text-[1.375rem] font-bold">{tl.notConnected}</p>
          <p className="text-sm leading-normal text-primary-soft">{tl.offText(Il)}</p>
          {!example && line?.target && (
            <Link
              href={href as AnyRoute}
              className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-pill bg-surface px-[1.125rem] text-sm font-semibold text-ink hover:bg-primary-soft focus-visible:ring-4 focus-visible:ring-surface/40 focus-visible:outline-none"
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
