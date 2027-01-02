import {
  callDurationLabel,
  callOutcome,
  callReason,
  isSecretaryTodoOutcome,
  nationalCallerPhone,
  parseCallDetails,
  parseCallTurns,
  smsHref,
  type SecretaryCallSheetRow,
  type parseSecretaryRelay,
  type SecretaryVoice,
} from "@menao/core";
import { ArrowLeft, MessageSquareText, Phone } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { SecretaryCallToggle } from "@/components/pro/secretary-call-forms";
import {
  KnownCallerLine,
  SecretaryCallNext,
  type CallContext,
} from "@/components/pro/secretary-call-next";
import { OUTCOME_TONES, callAppointmentText, callText } from "@/components/pro/secretary-calls";
import { VoiceAvatar } from "@/components/pro/secretary-voice-avatar";
import { SheetChip } from "@/components/pro/sheet";
import { fr } from "@/i18n/fr";
import type { CallLink, KnownCaller } from "@/lib/artisan/secretary-people";
import { formatDayTimeInline, formatTime } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const c = fr.pro.secretaryCalls;
const s = c.sheet;

const card = "flex flex-col gap-3 rounded-[1.5rem] bg-surface p-5 shadow-card";
const nextButton =
  "flex min-h-[3.125rem] items-center gap-2.5 rounded-2xl border border-border bg-surface px-4 text-left text-[0.9375rem] font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/**
 * Fiche d'un appel de la secrétaire (F-276, ADR 0472, maquette « Fiche d'un appel ») : qui a
 * appelé (numéro complet, rappeler, SMS), ce que la secrétaire a compris (résumé, détails), la
 * suite à donner, puis la conversation écrite, dépliable. Pas d'audio : « Écouter le résumé » de la
 * maquette n'existe pas.
 */
export function SecretaryCallSheet({
  call,
  voice,
  caller,
  link,
  context,
  relay,
}: {
  call: SecretaryCallSheetRow;
  voice: SecretaryVoice;
  /** Client reconnu à son numéro, et ce qui est né de cet appel (F-424). */
  caller?: KnownCaller;
  link?: CallLink;
  context: CallContext;
  /** Transfert d'urgence et SMS de la secrétaire (F-277), absents dans les exemples. */
  relay?: ReturnType<typeof parseSecretaryRelay>;
}) {
  const { base } = context;
  const outcome = callOutcome(call);
  const appointment = callAppointmentText(call);
  const reason = callReason(call);
  const details = parseCallDetails(call.details);
  const turns = parseCallTurns(call.transcript);
  const name = call.caller_name ?? caller?.name ?? c.anonymous;
  const duration = callDurationLabel(call.duration_s);
  const rows: [string, ReactNode][] = [];
  if (details.metier) {
    rows.push([s.details.metier, details.metier[0]?.toUpperCase() + details.metier.slice(1)]);
  }
  if (details.societe) rows.push([s.details.societe, details.societe]);
  if (details.adresse) rows.push([s.details.adresse, details.adresse]);
  if (details.souhait) rows.push([s.details.souhait, details.souhait]);
  if (appointment) rows.push([s.details.appointment, appointment]);
  if (reason && call.summary) rows.push([s.details.message, `« ${reason} »`]);
  if (relay?.transfer) {
    const urgentSms = relay.transfer !== "abouti" && relay.urgentSms;
    rows.push([
      s.details.transfer,
      [s.relay.transfer[relay.transfer], urgentSms && s.relay.urgentSms[urgentSms]]
        .filter(Boolean)
        .join(" · "),
    ]);
  }
  if (relay?.callerSms) rows.push([s.details.callerSms, s.relay.callerSms[relay.callerSms]]);

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-[40rem] flex-col gap-4 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex items-center gap-2.5">
          <Link
            href={`${base}/secretaire` as AnyRoute}
            aria-label={s.back}
            className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
          </Link>
          <span className="flex-1 font-semibold">{s.title(formatTime(call.started_at))}</span>
          <SheetChip tone={OUTCOME_TONES[outcome]}>{c.tags[outcome]}</SheetChip>
        </div>

        <section aria-labelledby="appel-nom" className={card}>
          <h1 id="appel-nom" className="text-[1.625rem] font-extrabold">
            {name}
          </h1>
          <span className="text-sm text-label">
            {[call.city, formatDayTimeInline(call.started_at), duration && s.duration(duration)]
              .filter(Boolean)
              .join(" · ")}
          </span>
          {caller && (
            <KnownCallerLine
              key={call.id}
              caller={caller}
              base={base}
              callId={call.id}
              link={link}
            />
          )}
          {call.caller_phone ? (
            <>
              <span className="flex flex-wrap items-center gap-2 text-base font-semibold tabular-nums">
                {nationalCallerPhone(call.caller_phone)}
                {call.caller_phone_captured && (
                  <span className="rounded-full bg-success-soft px-2 py-0.5 text-[0.6875rem] font-bold text-success">
                    {s.verified}
                  </span>
                )}
              </span>
              <div className="mt-1 flex flex-wrap gap-2">
                <a
                  href={`tel:${call.caller_phone}`}
                  className="flex h-[3.125rem] flex-auto items-center justify-center gap-2 rounded-pill px-3 bg-primary text-[0.9375rem] font-bold text-primary-foreground hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
                >
                  <Phone aria-hidden="true" className="size-4" />
                  {c.callBack}
                </a>
                <a
                  href={smsHref(call.caller_phone)}
                  className="flex h-[3.125rem] flex-auto items-center justify-center gap-2 rounded-pill px-3 border border-border bg-surface text-[0.9375rem] font-bold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <MessageSquareText aria-hidden="true" className="size-4" />
                  {s.sms}
                </a>
              </div>
            </>
          ) : (
            <p className="text-sm text-label">{s.noNumber}</p>
          )}
        </section>

        <section aria-labelledby="appel-compris" className={card}>
          <div className="flex items-center gap-2.5">
            <VoiceAvatar voice={voice} className="size-8" />
            <h2 id="appel-compris" className="text-[1.0625rem] font-extrabold">
              {s.understood(voice.name)}
            </h2>
          </div>
          <p className="text-[0.9375rem] leading-relaxed">{callText(call)}</p>
          {rows.length > 0 && (
            <dl className="flex flex-col gap-2 border-t border-border pt-3">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 text-sm">
                  <dt className="text-label">{label}</dt>
                  <dd className="text-right font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {(isSecretaryTodoOutcome(outcome) || call.done_at) && (
          <section aria-labelledby="appel-suite" className={`${card} gap-2.5`}>
            <h2 id="appel-suite" className="text-[1.0625rem] font-extrabold">
              {s.next}
            </h2>
            <SecretaryCallNext
              call={call}
              caller={caller}
              link={link}
              context={context}
              className={nextButton}
              iconClassName="size-[1.125rem] shrink-0 text-primary-strong"
            />
            <SecretaryCallToggle
              id={call.id}
              done={Boolean(call.done_at)}
              labels={{ done: s.markDone, todo: s.markTodo }}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-label hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-60"
            />
          </section>
        )}

        <details className="group rounded-[1.5rem] bg-surface px-5 py-[1.125rem] shadow-card">
          <summary className="cursor-pointer text-[0.9375rem] font-bold">{s.conversation}</summary>
          {turns.length === 0 ? (
            <p className="mt-3.5 text-sm text-label">{s.noConversation}</p>
          ) : (
            <ol className="mt-3.5 flex flex-col gap-2.5 text-sm leading-normal">
              {turns.map((turn, i) => (
                <li
                  key={i}
                  className={`max-w-[85%] rounded-[0.875rem] px-3 py-2 ${
                    turn.role === "secretaire"
                      ? "self-start bg-primary-softer"
                      : "self-end bg-background"
                  }`}
                >
                  <span className="sr-only">
                    {turn.role === "secretaire" ? voice.name : s.caller} :{" "}
                  </span>
                  {turn.text}
                </li>
              ))}
            </ol>
          )}
        </details>
      </div>
    </main>
  );
}
