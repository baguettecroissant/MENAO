import { ArrowRight } from "lucide-react";
import { CallbackLink } from "@/components/pro-landing/callback-link";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import "./entry-price.css";

const t = fr.pro.landing.entry;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/**
 * Le seul prix du site public (F-503) : celui de la première formule, sur une plaque émaillée. Les
 * trois tarifs se découvrent juste après la création du compte, avant tout document.
 */
export function EntryPrice({ cents }: { cents: number }) {
  return (
    <div className="ep-block">
      <div className="ep-plaque">
        <p className="ep-price">
          <span>{t.from}</span>
          <b>{euros.format(cents / 100)}</b>
          <span>{t.unit}</span>
        </p>
        <p className="ep-text">{frenchSpacing(t.text)}</p>
      </div>
      <div className="ep-actions">
        <ButtonLink href="/pro/inscription" size="lg" variant="dark">
          {t.see}
          <ArrowRight aria-hidden="true" className="size-[1.125rem]" strokeWidth={2.4} />
        </ButtonLink>
        <CallbackLink />
      </div>
      <p className="ep-hint">{t.hint}</p>
    </div>
  );
}
