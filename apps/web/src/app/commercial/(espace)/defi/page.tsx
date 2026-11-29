import { challengeProgress, parisToday } from "@menao/core";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";
import { parseChallenge } from "@/lib/commercial/team";

const t = fr.commercialTeam.challenge;

export const metadata: Metadata = { title: `${t.eyebrow} — MENAO`, robots: { index: false } };

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/**
 * Défi d'équipe (F-199, lot 88, ADR 0399) : un objectif commun et facultatif, la part de chacun par
 * ordre alphabétique ; aucun quota, aucun classement, aucun effet sur les primes.
 */
export default async function CommercialChallengePage() {
  const space = await getCommercialSpace("/commercial/defi");
  const { data } = space.active
    ? await space.supabase.rpc("commercial_current_challenge")
    : { data: null };
  const challenge = parseChallenge(data);
  const progress = challenge
    ? challengeProgress({
        done: challenge.done,
        target: challenge.target,
        endsOn: challenge.ends_on,
        today: parisToday(),
      })
    : null;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={"/commercial/journee" as Route}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        {!space.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : !challenge || !progress ? (
          <EmptyState illustration="documents">{t.none}</EmptyState>
        ) : (
          <>
            <section className="flex flex-col gap-3 rounded-[1.25rem] bg-[linear-gradient(150deg,var(--color-primary)_0%,#2c3f86_100%)] p-5 text-white">
              <span className="text-xs font-bold tracking-[0.06em] uppercase opacity-80">
                {t.eyebrow}
              </span>
              <h1 className="text-[1.5rem] leading-tight font-bold text-white">
                {challenge.title}
              </h1>
              <div className="flex items-baseline gap-2">
                <b className="text-[2.75rem] leading-none tabular-nums">{challenge.done}</b>
                <span className="text-[0.9375rem] opacity-85">{t.of(challenge.target)}</span>
              </div>
              <span className="h-2.5 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-white"
                  style={{ width: `${progress.percent}%` }}
                />
              </span>
              <span className="text-[0.84375rem] opacity-90">
                {progress.reached ? t.reached : t.remaining(progress.remaining, progress.daysLeft)}
                {challenge.reward ? ` ${t.reward(challenge.reward)}` : ""}
              </span>
            </section>
            <section className="flex flex-col rounded-card border border-border bg-surface p-4 shadow-card">
              <h2 className="text-[1.0625rem]">{t.contributions}</h2>
              <p className="pb-1 text-[0.78125rem] text-muted-foreground">{t.contributionsHint}</p>
              <ul>
                {challenge.members.map((m) => (
                  <li key={m.nom} className="flex items-center gap-3 border-t border-border py-2.5">
                    <span className="flex size-[2.125rem] shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-extrabold text-primary-strong">
                      {initials(m.nom)}
                    </span>
                    <span className="flex-1 text-sm">
                      {m.nom} {m.me ? t.you : ""}
                    </span>
                    <b className="text-sm tabular-nums">+{m.valides}</b>
                  </li>
                ))}
              </ul>
            </section>
            <p className="flex items-start gap-2.5 rounded-card bg-background px-4 py-3 text-[0.8125rem] leading-snug text-label">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {t.free}
            </p>
          </>
        )}
      </div>
    </main>
  );
}
