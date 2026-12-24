import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import terminalHaut from "../assets/terminal-haut.avif";
import terminalLarge from "../assets/terminal-large.avif";
import { CheckList } from "../check-list";
import { WallCard } from "../wall-card";
import "./stripe-card.css";

const t = fr.pages.guarantees.stripe;

/** Stripe en quelques mots (F-03) : ce que c'est, puis pourquoi MENAO travaille avec. */
export function StripeCard() {
  return (
    <>
      <WallCard
        shot={{ wide: terminalLarge, tall: terminalHaut }}
        wall="207 177 142"
        className="sp-card"
      >
        <h3 className="sp-title">{frenchSpacing(t.title)}</h3>
        <p className="sp-text">{frenchSpacing(t.text)}</p>
      </WallCard>
      <div className="sd-wrap grid gap-6 pt-12 lg:grid-cols-2 lg:gap-20 lg:pt-20">
        <h4 className="max-w-[14em] text-3xl leading-[1.08] font-bold tracking-[-0.03em] text-balance lg:text-[clamp(2.25rem,3.2vw,3.25rem)]">
          {frenchSpacing(t.why)}
        </h4>
        <CheckList items={t.reasons} />
      </div>
    </>
  );
}
