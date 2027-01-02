"use client";

import {
  aLieu,
  softwareMonthlyCents,
  softwareTrialDaysLeft,
  type SoftwareAccess,
  type SoftwareOption,
} from "@menao/core";
import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { RealObject } from "@/components/objects/objects";
import { sheetCard } from "@/components/pro/sheet";
import { Alert, Button, ButtonLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { settingsHref } from "@/lib/artisan/settings-paths";
import {
  alertMyArea,
  requestSoftwareJobs,
  setSoftwareOption,
  type SoftwareResult,
} from "@/lib/artisan/software-actions";
import type { SoftwareSpace } from "@/lib/artisan/space";
import { formatDay, formatEuros } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pro.software;

/** Accueil : les jours d'essai qui restent, et le lien vers la formule. */
export function SoftwareTrialBanner({ software, now }: { software: SoftwareSpace; now: Date }) {
  const days = softwareTrialDaysLeft(software.trialEndsAt, now);
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-card border px-4 py-3 ${
        days > 0 ? "border-primary/20 bg-primary-softer" : "border-warning/30 bg-warning-soft"
      }`}
    >
      <p className="text-[0.9375rem]">
        <b>{days > 0 ? t.banner.left(days) : t.ended.title}</b>{" "}
        <span className="text-label">{days > 0 ? t.banner.text : t.ended.text}</span>
      </p>
      <Link
        href={settingsHref("formule")}
        className={`inline-flex min-h-touch items-center gap-1 text-[0.9375rem] font-semibold text-primary-strong hover:underline ${focusRing}`}
      >
        {t.banner.cta}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}

/**
 * « Ma formule » avec le logiciel seul (F-515) : le prix après l'essai, les deux options à essayer
 * d'un toucher, et le chemin vers les demandes de chantier.
 */
export function SoftwarePlan({
  access,
  commune,
  now,
}: {
  access: SoftwareAccess;
  commune: string | null;
  now: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [alerted, setAlerted] = useState(false);
  const [options, choose] = useOptimistic(
    access.options,
    (current: SoftwareOption[], changed: { code: string; on: boolean }) =>
      current.map((o) => (o.code === changed.code ? { ...o, chosen: changed.on } : o)),
  );
  const days = softwareTrialDaysLeft(access.trialEndsAt, new Date(now));
  const run = (task: () => Promise<SoftwareResult | undefined>, then?: () => void) =>
    start(async () => {
      setError(null);
      const result = await reachServer(task());
      if (result?.error) return setError(result.error);
      then?.();
    });

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      {error && <Alert tone="error">{error}</Alert>}
      <section aria-labelledby="logiciel-prix" className={sheetCard}>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="flex flex-col gap-1">
            <h2 id="logiciel-prix" className="text-lg sm:text-xl">
              {t.plan.name}
            </h2>
            <p className="text-[0.9375rem] text-label">
              {days > 0 ? t.plan.trial(formatDay(access.trialEndsAt), days) : t.ended.title}
            </p>
          </div>
          <p className="flex items-baseline gap-2" aria-live="polite">
            <b className="font-display text-[2.25rem] leading-none tracking-tight">
              {formatEuros(softwareMonthlyCents({ priceCents: access.priceCents, options }))}
            </b>
            <span className="text-sm text-label">{t.plan.perMonth}</span>
          </p>
        </div>
        {days > 0 ? (
          <p className="text-sm text-muted-foreground">{t.plan.nothing}</p>
        ) : (
          <>
            <p className="text-[0.9375rem]">{t.ended.long}</p>
            <ButtonLink href="/contact" block={false} className="self-start">
              {t.ended.cta}
            </ButtonLink>
          </>
        )}
      </section>

      <section aria-labelledby="logiciel-options" className="flex flex-col gap-3">
        <h2 id="logiciel-options" className="text-lg sm:text-xl">
          {t.options.title}
        </h2>
        <ul className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
          {options.map((option) => (
            <li
              key={option.code}
              className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-border p-4 first:border-t-0 sm:flex-nowrap sm:p-5"
            >
              <RealObject
                name={option.code === "manon" ? "combine" : "planchette"}
                className="size-12 shrink-0"
              />
              <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                <h3 className="font-sans text-base font-bold">{option.name}</h3>
                <p className="text-[0.9375rem] text-label">{frenchSpacing(option.detail)}</p>
                <p className="text-sm font-semibold">
                  {t.options.price(formatEuros(option.priceCents))}
                  {days > 0 && option.trialMinutes !== null && (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {t.options.trialMinutes(option.trialMinutes)}
                    </span>
                  )}
                </p>
              </div>
              <Button
                type="button"
                variant={option.chosen ? "outline" : "primary"}
                block={false}
                aria-pressed={option.chosen}
                disabled={pending || !access.active}
                onClick={() => {
                  const on = !option.chosen;
                  run(
                    async () => {
                      choose({ code: option.code, on });
                      return setSoftwareOption(option.code, on);
                    },
                    () => router.refresh(),
                  );
                }}
                className="max-sm:w-full"
              >
                {option.chosen && <Check aria-hidden="true" className="size-4" />}
                {option.chosen ? t.options.on : t.options.try}
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="logiciel-chantiers" className={sheetCard}>
        <div className="flex items-start gap-4">
          <RealObject name="casque" className="size-12 shrink-0" />
          <div className="flex flex-col gap-1">
            <h2 id="logiciel-chantiers" className="text-lg sm:text-xl">
              {t.jobs.title}
            </h2>
            <p className="text-[0.9375rem] text-label">
              {access.jobsRequested
                ? t.jobs.pending
                : access.jobsOpen
                  ? t.jobs.open
                  : t.jobs.closed(commune ? aLieu(commune) : t.jobs.here)}
            </p>
          </div>
        </div>
        {alerted ? (
          <Alert tone="success">{t.jobs.alerted}</Alert>
        ) : access.jobsRequested ? (
          <div className="flex flex-wrap gap-2.5">
            <ButtonLink href="/pro/onboarding" block={false}>
              {t.jobs.finish}
            </ButtonLink>
            <Button
              type="button"
              variant="outline"
              block={false}
              disabled={pending}
              onClick={() =>
                run(
                  () => requestSoftwareJobs(false),
                  () => router.refresh(),
                )
              }
            >
              {t.jobs.cancel}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {!access.jobsOpen && (
              <Button
                type="button"
                variant="outline"
                block={false}
                disabled={pending}
                onClick={() => run(alertMyArea, () => setAlerted(true))}
              >
                {t.jobs.alert}
              </Button>
            )}
            <Button
              type="button"
              variant={access.jobsOpen ? "primary" : "outline"}
              block={false}
              disabled={pending}
              onClick={() => run(() => requestSoftwareJobs(true))}
            >
              {access.jobsOpen ? t.jobs.start : t.jobs.alsoHere}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
