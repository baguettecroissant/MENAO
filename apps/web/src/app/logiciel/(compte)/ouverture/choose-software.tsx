"use client";

import {
  SOFTWARE_CHECKOUT_PATH,
  softwareCentsWithVat,
  softwareMonthlyCents,
  type SoftwareOffer,
} from "@menao/core";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { useWishedOptions } from "@/components/software/wished-options";
import { Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatEuros } from "@/lib/format";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pro.software.opening;

/**
 * Le logiciel, les options à cocher, et ce qui est prélevé aujourd'hui, TVA comprise. Celles
 * choisies sur la page du logiciel sont déjà cochées (F-518).
 */
export function ChooseSoftware({ offer }: { offer: SoftwareOffer }) {
  const wished = useWishedOptions();
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const options = offer.options.map((o) => ({
    ...o,
    chosen: changed[o.code] ?? (o.chosen || wished.includes(o.code)),
  }));
  const [leaving, setLeaving] = useState(false);
  const month = softwareMonthlyCents({ priceCents: offer.priceCents, options });
  const pay = () => {
    setLeaving(true);
    const chosen = options.filter((o) => o.chosen).map((o) => o.code);
    // Page chargée en entier : le formulaire de Stripe n'est autorisé que sur elle (next.config.ts).
    window.location.assign(
      `${SOFTWARE_CHECKOUT_PATH}${chosen.length > 0 ? `?options=${chosen.join(",")}` : ""}`,
    );
  };
  return (
    <div className="flex flex-col gap-5">
      <ul className="overflow-hidden rounded-card border border-border bg-surface">
        <li className="flex items-baseline justify-between gap-4 p-4">
          <span className="flex flex-col gap-0.5">
            <b>{t.base}</b>
            <span className="text-sm text-label">{t.baseText}</span>
          </span>
          <b className="shrink-0 whitespace-nowrap">{formatEuros(offer.priceCents)}</b>
        </li>
        {options.map((option) => (
          <li key={option.code} className="border-t border-border">
            <label
              className={`flex cursor-pointer items-start gap-3.5 p-4 transition-colors ${option.chosen ? "bg-primary-softer" : ""}`}
            >
              <input
                type="checkbox"
                checked={option.chosen}
                onChange={(e) => setChanged({ ...changed, [option.code]: e.target.checked })}
                className={`mt-0.5 size-5 shrink-0 accent-primary ${focusRing}`}
              />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b>{option.name}</b>
                <span className="text-sm text-label">{frenchSpacing(option.detail)}</span>
              </span>
              <b className="shrink-0 whitespace-nowrap">+ {formatEuros(option.priceCents)}</b>
            </label>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="flex flex-col gap-1">
        <span className="flex items-baseline justify-between gap-4 text-lg font-bold">
          <span>{t.today}</span>
          <span className="whitespace-nowrap">
            {formatEuros(softwareCentsWithVat(month))} {t.withVat}
          </span>
        </span>
        <span className="text-sm text-label">{t.then(formatEuros(month))}</span>
      </p>
      <Button size="lg" disabled={leaving} className="rounded-full" onClick={pay}>
        {t.pay}
        <ArrowRight aria-hidden="true" className="size-5" />
      </Button>
    </div>
  );
}
