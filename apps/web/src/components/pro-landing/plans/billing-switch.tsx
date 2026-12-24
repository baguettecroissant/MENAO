import { ANNUAL_FREE_MONTHS } from "@menao/core";
import { fr } from "@/i18n/fr";
import interrupteur from "./assets/interrupteur.webp";
import "./billing-switch.css";

const t = fr.pro.landing.billing;

/**
 * Au mois ou à l'année (F-15, F-348) : un interrupteur de porcelaine et de laiton, entre les deux
 * choix. Les boutons portent les mots ; l'interrupteur bascule d'un côté à l'autre.
 */
export function BillingSwitch({
  yearly,
  onChange,
}: {
  yearly: boolean;
  onChange: (yearly: boolean) => void;
}) {
  return (
    <div role="group" aria-label={t.label} className="bs-row" data-yearly={yearly || undefined}>
      <button
        type="button"
        aria-pressed={!yearly}
        onClick={() => onChange(false)}
        className="bs-choice"
      >
        {t.monthly}
      </button>
      {/* Raccourci à la souris et au doigt ; au clavier et au lecteur d'écran, les deux boutons. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
      <img
        src={interrupteur.src}
        alt=""
        width={224}
        height={227}
        decoding="async"
        draggable={false}
        onClick={() => onChange(!yearly)}
        className="bs-switch"
      />
      <button
        type="button"
        aria-pressed={yearly}
        onClick={() => onChange(true)}
        className="bs-choice"
      >
        {t.yearly}
        <span className="bs-gift">{t.yearlyBadge(ANNUAL_FREE_MONTHS)}</span>
      </button>
    </div>
  );
}
