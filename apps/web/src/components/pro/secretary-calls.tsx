import { settingsHref } from "@/lib/artisan/settings-paths";
import {
  callReason,
  callRequestPath,
  callRequestText,
  smsHref,
  type SecretaryCallOutcome,
  type SecretaryCallRow,
  type VoiceGauge,
} from "@menao/core";
import type { Route } from "next";
import Link from "next/link";
import { TextLink } from "@/components/ui";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { formatDayTimeInline, formatTime, formatTimeAgo } from "@/lib/format";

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
  `${base}/agenda?semaine=${parisDay.format(new Date(at))}` as Route;

/**
 * « Créer la demande » (F-276) : aucune création de demande par l'artisan n'existe ; le client
 * reçoit par SMS (envoyé par l'artisan depuis son téléphone) le lien de sa demande directe déjà
 * décrite, qu'il vérifie et envoie lui-même (ADR 0472). Null sans numéro ni description.
 */
export function callRequestSms(
  call: SecretaryCallRow,
  artisanId: string,
  company: string,
): string | null {
  const description = callRequestText({
    summary: call.summary,
    reason: callReason(call),
    city: call.city,
  });
  if (!call.caller_phone || !description || !artisanId) return null;
  const url = `${env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}${callRequestPath(artisanId, company, description)}`;
  return smsHref(call.caller_phone, c.requestSms(company, url));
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
      className="flex flex-wrap items-center gap-x-7 gap-y-2 rounded-[1.25rem] bg-surface px-5 py-3.5 shadow-card"
    >
      <span className="text-[0.8125rem] font-medium text-label">{c.weekLabel}</span>
      {(
        [
          [week.appels, c.strip.calls],
          [week.rendez_vous, c.strip.appointments],
          [week.demarchages, c.strip.prospecting],
        ] as const
      ).map(([n, label]) => (
        <span key={label(2)} className="text-[0.9375rem]">
          <strong className={figure}>{n}</strong> {label(n)}
        </span>
      ))}
      <span className="flex items-center gap-2.5 text-sm text-label sm:ml-auto">
        {total > 0
          ? c.strip.minutes(gauge.usedMinutes, total)
          : c.strip.minutesUsed(gauge.usedMinutes)}
        {total > 0 && (
          <span aria-hidden="true" className="block h-1.5 w-28 rounded-full bg-primary-soft">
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
        href={settingsHref as Route}
        className="ml-1 text-[0.8125rem] font-semibold text-primary-strong hover:underline focus-visible:underline focus-visible:outline-none"
      >
        {c.dutiesEdit}
      </Link>
    </section>
  );
}

/**
 * « Ce qu'elle fait pour vous » en détail (maquette « Ma secrétaire », F-277, ADR 0473), dans les
 * réglages : les règles avec leur explication, puis ses consignes.
 */
export function SecretaryDuties({
  il,
  rules,
  instructions,
}: {
  /** « elle » ou « il » : accordé à la voix choisie. */
  il: string;
  rules: ReturnType<typeof secretaryDutyRules>;
  instructions: string | null;
}) {
  const d = c.duties;
  const all = instructions?.trim()
    ? [
        ...rules,
        { on: true, color: "#2f4ad8", title: d.instructions, text: `« ${instructions.trim()} »` },
      ]
    : rules;
  return (
    <section
      aria-labelledby="secretaire-fait-detail"
      className="flex flex-col gap-3.5 rounded-[1.5rem] bg-surface p-[1.375rem] shadow-card"
    >
      <h2 id="secretaire-fait-detail" className="text-lg font-extrabold">
        {d.title(il)}
      </h2>
      <ul className="flex flex-col gap-3.5">
        {all.map((rule) => (
          <li key={rule.title + rule.color} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={`mt-1.5 size-2.5 shrink-0 rounded-full ${rule.on ? "" : "bg-border-strong"}`}
              style={rule.on ? { backgroundColor: rule.color } : undefined}
            />
            <span className="flex flex-col gap-0.5">
              <strong className={`text-sm ${rule.on ? "" : "text-muted-foreground"}`}>
                {rule.title}
              </strong>
              <span className="text-[0.8125rem] leading-snug text-label">
                {rule.text}
                {!rule.on && <span className="sr-only"> ({d.off})</span>}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
