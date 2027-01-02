import { settingsHref } from "@/lib/artisan/settings-paths";
import {
  callAppointmentState,
  callMissed,
  callReason,
  type SecretaryCallOutcome,
  type SecretaryCallRow,
  type VoiceGauge,
} from "@menao/core";
import Link from "next/link";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayTimeInline, formatTime, formatTimeAgo } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const c = fr.pro.secretaryCalls;
const parisDay = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });

/** Couleur de l'étiquette d'un appel (maquette « Ma secrétaire »). */
export const OUTCOME_TONES: Record<
  SecretaryCallOutcome,
  "danger" | "primary" | "neutral" | "warning"
> = {
  urgent: "danger",
  rendez_vous: "primary",
  message: "neutral",
  demarchage: "warning",
  manque: "danger",
  sans_suite: "neutral",
};

/** « il y a 12 min », « aujourd'hui, 09h40 », « hier, 18h05 », puis la date. */
export function callWhen(iso: string, now: Date = new Date()): string {
  const minutes = (now.getTime() - new Date(iso).getTime()) / 60_000;
  if (minutes < 60) return formatTimeAgo(iso, now);
  const day = parisDay.format(new Date(iso));
  if (day === parisDay.format(now)) return c.today(formatTime(iso));
  if (day === parisDay.format(new Date(now.getTime() - 86_400_000))) {
    return c.yesterday(formatTime(iso));
  }
  return formatDayTimeInline(iso);
}

/** Lien de l'agenda sur la semaine d'un rendez-vous. */
export const agendaWeekHref = (base: string, at: string) =>
  `${base}/agenda?semaine=${parisDay.format(new Date(at))}` as AnyRoute;

/** Résumé d'un appel ; non pris : la raison, et combien de fois ce numéro a essayé (F-423). */
export function callText(call: SecretaryCallRow): string {
  const missed = callMissed(call);
  if (missed)
    return [c.missed[missed.reason], c.missed.times(missed.times)].filter(Boolean).join(" ");
  const reason = callReason(call);
  return call.summary ?? (reason ? `« ${reason} »` : c.noSummary);
}

/** Rendez-vous de l'appel, tel qu'il est maintenant dans l'agenda : posé, déplacé ou retiré. */
export function callAppointmentText(call: SecretaryCallRow): string | null {
  const appointment = callAppointmentState(call);
  if (!appointment) return null;
  const when = formatDayTimeInline(appointment.at);
  return appointment.state === "pose" ? when : c.appointment[appointment.state](when);
}

/**
 * Les chiffres de la semaine sur une seule ligne (V2, F-280) : appels pris, rendez-vous posés,
 * démarchages écartés (vrais appels, depuis lundi), puis les minutes du mois avec leur jauge.
 */
export function SecretaryWeek({
  week,
  gauge,
  recharge,
}: {
  week: { appels: number; rendez_vous: number; demarchages: number };
  gauge: VoiceGauge;
  /** Lien « Recharger » (patron, recharges incluses). */
  recharge: boolean;
}) {
  const total = gauge.includedMinutes + gauge.topUpMinutes;
  const share = total > 0 ? Math.min(1, gauge.usedMinutes / total) : 0;
  const bar =
    gauge.level === "epuise" ? "bg-danger" : gauge.level === "alerte" ? "bg-warning" : "bg-primary";
  const figure = "font-display text-xl font-extrabold tabular-nums";
  return (
    <section
      aria-label={c.weekLabel}
      className="grid grid-cols-3 items-start gap-x-3 gap-y-3 rounded-card border border-border bg-surface px-5 py-4 shadow-card sm:flex sm:flex-wrap sm:items-center sm:gap-x-7 sm:gap-y-2"
    >
      <span className="col-span-3 text-sm font-semibold">{c.weekLabel}</span>
      {(
        [
          [week.appels, c.strip.calls],
          [week.rendez_vous, c.strip.appointments],
          [week.demarchages, c.strip.prospecting],
        ] as const
      ).map(([n, label]) => (
        <span
          key={label(2)}
          className="flex flex-col text-sm leading-tight text-label sm:flex-row sm:items-baseline sm:gap-1.5 sm:text-[0.9375rem] sm:text-foreground"
        >
          <strong className={`${figure} text-foreground`}>{n}</strong> {label(n)}
        </span>
      ))}
      <span className="col-span-3 flex items-center gap-2.5 border-t border-border pt-3 text-sm text-label sm:ml-auto sm:border-0 sm:pt-0">
        {total > 0
          ? c.strip.minutes(gauge.usedMinutes, total)
          : c.strip.minutesUsed(gauge.usedMinutes)}
        {total > 0 && (
          <span
            aria-hidden="true"
            className="block h-1.5 w-28 rounded-full bg-primary-soft max-sm:flex-1"
          >
            <span
              className={`block h-1.5 rounded-full ${bar}`}
              style={{ width: `${Math.round(share * 100)}%` }}
            />
          </span>
        )}
        {recharge && (
          <TextLink href={settingsHref("formule")} className="text-[0.8125rem]">
            {fr.pro.secretaryPage.recharge}
          </TextLink>
        )}
      </span>
    </section>
  );
}

type DutySettings = {
  canBook: boolean;
  transferUrgent: boolean;
  smsCaller: boolean;
  screenSpam: boolean;
  announceClosed: boolean;
};

/**
 * Les cinq règles de la secrétaire (F-277, ADR 0473) avec leur pastille de couleur, d'après ses
 * réglages réels ; une règle coupée passe en gris avec sa variante (« Pas de rendez-vous »…).
 */
export function secretaryDutyRules({
  il,
  Il,
  settings,
  hours,
  visit,
  screened,
}: {
  il: string;
  Il: string;
  settings: DutySettings;
  hours: boolean;
  visit: string;
  screened: number;
}): { on: boolean; color: string; title: string; text: string }[] {
  const d = c.duties;
  return [
    {
      on: settings.canBook,
      color: "#4869f6",
      ...(!settings.canBook ? d.rdvOff : !hours ? d.rdvNoHours(il) : d.rdv(visit)),
    },
    {
      on: settings.transferUrgent,
      color: "#ef4444",
      ...(settings.transferUrgent ? d.urgence(il) : d.urgenceOff(Il)),
    },
    { on: settings.smsCaller, color: "#22c55e", ...(settings.smsCaller ? d.sms : d.smsOff) },
    {
      on: settings.screenSpam,
      color: "#f59e0b",
      ...(settings.screenSpam ? d.demarchage(screened) : d.demarchageOff),
    },
    {
      on: settings.announceClosed,
      color: "#8b93a1",
      ...(settings.announceClosed ? d.horaires(il) : d.horairesOff(Il)),
    },
  ];
}

/**
 * « Ce qu'elle fait pour vous » en pastilles (V2, F-280), sur la page des appels : une pastille
 * par règle (grise si coupée, le détail au survol), puis « Modifier » vers les réglages.
 */
export function SecretaryDutyChips({
  il,
  rules,
  settingsHref,
}: {
  il: string;
  rules: ReturnType<typeof secretaryDutyRules>;
  settingsHref: string;
}) {
  return (
    <section aria-labelledby="secretaire-fait" className="flex flex-wrap items-center gap-2">
      <h2
        id="secretaire-fait"
        className="mr-1 font-sans text-[0.8125rem] font-semibold tracking-normal text-label"
      >
        {c.dutiesShort(il)}
      </h2>
      <ul className="contents">
        {rules.map((rule) => (
          <li
            key={rule.title + rule.color}
            title={rule.text}
            className={`inline-flex h-[2.125rem] items-center gap-2 rounded-pill border border-border px-3 text-[0.8125rem] font-semibold ${
              rule.on ? "bg-surface" : "text-muted-foreground"
            }`}
          >
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${rule.on ? "" : "bg-border-strong"}`}
              style={rule.on ? { backgroundColor: rule.color } : undefined}
            />
            {rule.title}
            {!rule.on && <span className="sr-only"> ({c.duties.off})</span>}
          </li>
        ))}
      </ul>
      <Link
        href={settingsHref as AnyRoute}
        className="ml-1 text-[0.8125rem] font-semibold text-primary-strong hover:underline focus-visible:underline focus-visible:outline-none"
      >
        {c.dutiesEdit}
      </Link>
    </section>
  );
}
