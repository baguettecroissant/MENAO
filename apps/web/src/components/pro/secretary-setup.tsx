"use client";

import { HOURS_PRESETS, type SecretarySetupKey } from "@menao/core";
import { Check, Phone, Play } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { fr } from "@/i18n/fr";
import { saveHours } from "@/lib/artisan/agenda-actions";
import { SECRETARY_KEY } from "@/lib/artisan/menu-queries";
import { initialFormState } from "@/lib/auth/form";
import { useRefreshed } from "@/lib/query/use-refreshed";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.secretaryPage.line.setup;
const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-pill bg-primary px-[1.125rem] text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none disabled:opacity-60";
const outline =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/**
 * Mise en route de la secrétaire (F-424, ADR 0592) : tant qu'elle ne peut pas répondre, la page
 * commence par ce qu'il reste à faire. Trois étapes, une seule ouverte à la fois, avec son bouton ;
 * les horaires courants se posent en un toucher.
 */
export function SecretarySetupCard({
  steps,
  next,
  name,
  il,
  la,
  available,
  base,
}: {
  steps: { key: SecretarySetupKey; done: boolean }[];
  next: SecretarySetupKey;
  /** Prénom de la voix choisie. */
  name: string;
  il: string;
  /** « la » ou « le ». */
  la: string;
  /** Un numéro MENAO est ouvert pour recevoir les appels. */
  available: boolean;
  base: string;
}) {
  const left = steps.filter((step) => !step.done).length;
  return (
    <section
      aria-labelledby="secretaire-mise-en-route"
      className="@container flex flex-col gap-4 rounded-[1.5rem] border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      <h2 id="secretaire-mise-en-route" className="text-xl font-extrabold">
        {t.title(left, name)}
      </h2>
      <ol className="grid grid-cols-1 gap-2.5 @4xl:grid-cols-3 @4xl:gap-3">
        {steps.map((step, index) => {
          const open = step.key === next;
          return (
            <li
              key={step.key}
              aria-current={open ? "step" : undefined}
              className={`flex gap-3 rounded-[1.125rem] ${
                open
                  ? "bg-primary-softer p-4 ring-1 ring-primary/30"
                  : "bg-background px-4 py-2.5 @4xl:py-4"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  step.done
                    ? "bg-success-soft text-success"
                    : open
                      ? "bg-primary text-primary-foreground"
                      : "bg-surface text-label"
                }`}
              >
                {step.done ? <Check strokeWidth={3} className="size-4" /> : index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h3 className="pt-0.5 font-sans text-[0.9375rem] font-semibold">
                  {t[step.key].title}
                  {step.done && <span className="sr-only"> ({t.done})</span>}
                </h3>
                {!step.done && (
                  // En colonne étroite, les étapes suivantes n'ont que leur titre.
                  <p
                    className={`text-sm leading-snug text-label ${open ? "" : "hidden @4xl:block"}`}
                  >
                    {step.key === "ligne" ? t.ligne.text : t[step.key].text(il)}
                  </p>
                )}
                {open && step.key === "horaires" && <HoursStep base={base} />}
                {open && step.key === "ligne" && (
                  <LineStep available={available} la={la} base={base} />
                )}
                {open && step.key === "verifier" && (
                  <Link
                    href={`${base}/secretaire/brancher?verifier=1` as AnyRoute}
                    className={`${primary} mt-2 self-start`}
                  >
                    {t.verifier.action}
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function HoursStep({ base }: { base: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const refreshed = useRefreshed(SECRETARY_KEY);

  function usual() {
    setError(null);
    start(async () => {
      const form = new FormData();
      form.set("hours", JSON.stringify(HOURS_PRESETS.semaine));
      const result = await reachServer(saveHours(initialFormState, form));
      if (result.error) return setError(result.error);
      await refreshed();
    });
  }

  return (
    <div className="mt-2 flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={usual}
        disabled={pending}
        className={`${primary} flex-col !gap-0 !rounded-[1.25rem] py-2`}
      >
        {t.horaires.preset}
        <span className="text-[0.8125rem] font-medium">{t.horaires.presetHours}</span>
      </button>
      <Link
        href={`${base}/agenda/disponibilites` as AnyRoute}
        className="inline-flex min-h-9 items-center text-sm font-semibold text-primary-strong hover:underline focus-visible:underline focus-visible:outline-none"
      >
        {t.horaires.other}
      </Link>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function LineStep({ available, la, base }: { available: boolean; la: string; base: string }) {
  if (available) {
    return (
      <Link
        href={`${base}/secretaire/brancher` as AnyRoute}
        className={`${primary} mt-2 self-start`}
      >
        <Phone aria-hidden="true" className="size-4" />
        {t.ligne.action}
      </Link>
    );
  }
  return (
    <div className="mt-2 flex flex-col items-start gap-2.5">
      <p className="text-sm leading-snug text-label">{t.ligne.unavailable(la)}</p>
      <Link href={`${base}/secretaire?vue=reglages#entendre` as AnyRoute} className={outline}>
        <Play aria-hidden="true" className="size-4" />
        {t.ligne.tryIt}
      </Link>
    </div>
  );
}
