"use client";

import { ARTISAN_SIGNUP_DRAFT_KEY, type ArtisanSignupDraft } from "@menao/core";
import { ArrowRight, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { savePreparedPrefill, type PreparedPrefill } from "@/lib/artisan/prepared-prefill";
import { forgetPreparedSignup } from "@/lib/commercial/prepared-signup-actions";
import { formatPhone } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { SignupFrame } from "./signup-frame";

const t = fr.commercialField.preparedLanding;

const formatSiret = (siret: string) =>
  siret.replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, "$1 $2 $3 $4");

/**
 * Récapitulatif de l'inscription préparée (ADR 0395) ; « C'est bien moi » range le brouillon et les
 * coordonnées dans ce navigateur et ouvre le parcours d'inscription, avec le code du conseiller.
 */
export function PreparedLanding({
  keyValue,
  advisor,
  code,
  companyName,
  siret,
  tradeLabels,
  zone,
  draft,
  prefill,
}: {
  keyValue: string;
  advisor: string | null;
  code: string | null;
  companyName: string | null;
  siret: string;
  tradeLabels: string[];
  zone: string | null;
  draft: ArtisanSignupDraft;
  prefill: PreparedPrefill;
}) {
  const router = useRouter();
  const [forgotten, setForgotten] = useState(false);
  const [pending, startTransition] = useTransition();

  function start() {
    try {
      window.localStorage.setItem(ARTISAN_SIGNUP_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Stockage indisponible : le parcours repartira du début.
    }
    savePreparedPrefill(prefill);
    const search = new URLSearchParams({ reprendre: "1" });
    if (code) search.set("p", code);
    router.push(`/pro/inscription?${search.toString()}` as AnyRoute);
  }

  if (forgotten) {
    return (
      <SignupFrame scene="bag">
        <Alert tone="success">{t.forgotten}</Alert>
      </SignupFrame>
    );
  }

  const rows: [string, string | null][] = [
    [t.rows.company, [companyName, t.siret(formatSiret(siret))].filter(Boolean).join(" · ")],
    [t.rows.trades, tradeLabels.join(", ") || null],
    [t.rows.zone, zone],
    [t.rows.email, prefill.email],
    [t.rows.phone, prefill.phone ? formatPhone(prefill.phone) : null],
  ];

  return (
    <SignupFrame scene="bag">
      {advisor && (
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-ink font-display text-lg font-bold text-surface">
            {advisor.slice(0, 1).toUpperCase()}
          </span>
          <span className="flex flex-col">
            <span className="font-semibold">{t.advisor(advisor)}</span>
            <span className="text-[0.9375rem] text-label">{t.advisorText}</span>
          </span>
        </div>
      )}
      <h1 className="su-title">{t.title(prefill.firstName)}</h1>
      {/* Ce que le conseiller a noté, sur la même feuille que la fiche de l'entreprise. */}
      <dl className="su-company su-lines su-noted">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      <p className="text-[0.9375rem] text-label">{t.fixHint}</p>
      <section className="flex flex-col gap-1.5 text-[0.9375rem] leading-relaxed text-label">
        <p className="font-display text-[1.1875rem] font-bold tracking-tight text-foreground">
          {t.nextTitle}
        </p>
        <p>{t.nextText}</p>
      </section>
      <p className="flex items-start gap-2 text-sm leading-relaxed text-label">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t.privacy}
      </p>
      <p className="text-sm text-label">
        {t.forget}{" "}
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await forgetPreparedSignup(keyValue);
              if (result.status === "ok") setForgotten(true);
            })
          }
          className="font-semibold text-primary-strong hover:underline"
        >
          {t.forgetCta}
        </button>
      </p>
      <div className="su-foot">
        <Button type="button" size="lg" onClick={start} className="px-4 max-sm:text-[0.9375rem]">
          {t.cta}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </SignupFrame>
  );
}
