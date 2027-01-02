"use client";

import {
  SOFTWARE_OPENING_PATH,
  aLieu,
  softwareMonthlyCents,
  type SoftwareAccess,
} from "@menao/core";
import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { RealObject } from "@/components/objects/objects";
import { sheetCard } from "@/components/pro/sheet";
import { Alert, Button, ButtonLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { settingsHref } from "@/lib/artisan/settings-paths";
import {
  alertMyArea,
  openSoftwarePortal,
  renewSoftware,
  requestSoftwareJobs,
  setSoftwareOption,
  type SoftwareResult,
} from "@/lib/artisan/software-actions";
import type { SoftwareSpace } from "@/lib/artisan/space";
import { formatDay, formatEuros } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pro.software;

/** Accueil : seulement quand il y a quelque chose à faire, carte refusée ou abonnement arrêté. */
export function SoftwareBanner({ software }: { software: SoftwareSpace }) {
  if (software.active && !software.unpaid) return null;
  const text = software.unpaid ? t.banner.unpaid : t.banner.ended;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-card border border-warning/30 bg-warning-soft px-4 py-3"
    >
      <p className="text-[0.9375rem]">
        <b>{text.title}</b> <span className="text-label">{text.text}</span>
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

/** Ce que le bouton va changer, dit avant de le faire : il y a de l'argent en jeu. */
function Confirm({
  text,
  yes,
  pending,
  onYes,
  onNo,
}: {
  text: string;
  yes: string;
  pending: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <div
      role="group"
      aria-label={yes}
      className="flex w-full flex-col gap-3 rounded-2xl bg-muted p-4"
    >
      <p className="text-[0.9375rem]">{text}</p>
      <div className="flex flex-wrap gap-2.5">
        <Button type="button" block={false} disabled={pending} onClick={onYes}>
          {yes}
        </Button>
        <Button type="button" variant="outline" block={false} disabled={pending} onClick={onNo}>
          {t.options.cancel}
        </Button>
      </div>
    </div>
  );
}

/**
 * « Ma formule » avec le logiciel seul (F-515) : ce qui est payé chaque mois, la carte et l'arrêt,
 * les deux options, et le chemin vers les demandes de chantier.
 */
export function SoftwarePlan({
  access,
  commune,
}: {
  access: SoftwareAccess;
  commune: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [alerted, setAlerted] = useState(false);
  /** Ce qui attend une confirmation : l'abonnement, ou le code d'une option. */
  const [asked, ask] = useState<string | null>(null);
  /** Abonnement arrêté et mois fini : plus rien n'est choisi, tout se reprend. */
  const over = !access.active && !access.unpaid;
  const options = access.options.map((o) => ({ ...o, chosen: o.chosen && !over }));
  const end = access.periodEnd ? formatDay(access.periodEnd) : "";
  const run = (task: () => Promise<SoftwareResult | undefined>, then?: () => void) =>
    start(async () => {
      setError(null);
      const result = await reachServer(task());
      ask(null);
      if (result?.error) return setError(result.error);
      then?.();
    });
  const change = (task: () => Promise<SoftwareResult | undefined>) =>
    run(task, () => router.refresh());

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
              {access.unpaid
                ? t.banner.unpaid.title
                : !access.active
                  ? t.banner.ended.title
                  : access.stopping
                    ? t.plan.stopping(end)
                    : t.plan.next(end)}
            </p>
          </div>
          <p className="flex items-baseline gap-2" aria-live="polite">
            <b className="font-display text-[2.25rem] leading-none tracking-tight">
              {formatEuros(softwareMonthlyCents({ priceCents: access.priceCents, options }))}
            </b>
            <span className="text-sm text-label">{t.plan.perMonth}</span>
          </p>
        </div>
        {!access.active && !access.unpaid && <p className="text-[0.9375rem]">{t.plan.endedText}</p>}
        {asked === "abonnement" ? (
          <Confirm
            text={t.plan.stopConfirm(end)}
            yes={t.plan.stopYes}
            pending={pending}
            onYes={() => change(() => renewSoftware(false))}
            onNo={() => ask(null)}
          />
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {over && (
              <ButtonLink href={SOFTWARE_OPENING_PATH as AnyRoute} block={false}>
                {t.plan.again}
              </ButtonLink>
            )}
            {access.active && access.stopping && (
              <Button
                type="button"
                block={false}
                disabled={pending}
                onClick={() => change(() => renewSoftware(true))}
              >
                {t.plan.keep}
              </Button>
            )}
            <Button
              type="button"
              variant={access.unpaid ? "primary" : "outline"}
              block={false}
              disabled={pending}
              onClick={() => run(openSoftwarePortal)}
            >
              {access.unpaid ? t.plan.changeCard : t.plan.card}
            </Button>
            {access.active && !access.stopping && (
              <Button
                type="button"
                variant="ghost"
                block={false}
                disabled={pending}
                onClick={() => ask("abonnement")}
              >
                {t.plan.stop}
              </Button>
            )}
          </div>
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
              className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-border p-4 first:border-t-0 sm:p-5"
            >
              <RealObject
                name={option.code === "manon" ? "combine" : "planchette"}
                className="size-12 shrink-0"
              />
              <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                <h3 className="font-sans text-base font-bold">{option.name}</h3>
                <p className="text-[0.9375rem] text-label">{frenchSpacing(option.detail)}</p>
                <p className="flex flex-wrap items-center gap-x-3 text-sm font-semibold">
                  {t.options.price(formatEuros(option.priceCents))}
                  {option.chosen && (
                    <span className="inline-flex items-center gap-1 text-success">
                      <Check aria-hidden="true" className="size-4" />
                      {t.options.on}
                    </span>
                  )}
                  {option.openUntil && (
                    <span className="font-normal text-muted-foreground">
                      {t.options.openUntil(formatDay(option.openUntil))}
                    </span>
                  )}
                </p>
              </div>
              {asked === option.code ? (
                <Confirm
                  text={
                    option.chosen
                      ? t.options.stopConfirm(end)
                      : t.options.addConfirm(formatEuros(option.priceCents), end)
                  }
                  yes={option.chosen ? t.options.stopYes : t.options.addYes}
                  pending={pending}
                  onYes={() => change(() => setSoftwareOption(option.code, !option.chosen))}
                  onNo={() => ask(null)}
                />
              ) : (
                access.active && (
                  <Button
                    type="button"
                    variant={option.chosen || option.openUntil ? "outline" : "primary"}
                    block={false}
                    disabled={pending || access.unpaid}
                    // Option arrêtée ce mois-ci : déjà payée, la garder ne coûte rien aujourd'hui.
                    onClick={() =>
                      option.openUntil
                        ? change(() => setSoftwareOption(option.code, true))
                        : ask(option.code)
                    }
                    className="max-sm:w-full"
                  >
                    {option.chosen
                      ? t.options.stop
                      : option.openUntil
                        ? t.options.keep
                        : t.options.add}
                  </Button>
                )
              )}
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
