import { CLIENT_GAUGE_STEPS, clientChantierGauge, type ChantierStatus } from "@menao/core";
import tape from "@/components/assistant/assets/metre.webp";
import { fr } from "@/i18n/fr";
import "./tape-gauge.css";

const t = fr.clientSpace;

/**
 * Jauge Devis / Signé / Travaux / Réception (`clientChantierGauge`), au mètre ruban (F-353) : le
 * ruban s'arrête au milieu de l'étape en cours, dont le nom est en gras.
 */
export function ChantierGauge({ status }: { status: ChantierStatus }) {
  const current = clientChantierGauge(status);
  if (current === null) return null;
  const steps = CLIENT_GAUGE_STEPS.length;
  const at = Math.min(100, ((current + 0.5) / steps) * 100);
  return (
    <div role="group" aria-label={t.gauge.label} className="tg">
      <div aria-hidden="true" className="tg-line">
        {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
        <img src={tape.src} alt="" className="tg-case" />
        <span className="tg-slot">
          <span className="tg-band" style={{ "--at": `${at}%` } as React.CSSProperties} />
        </span>
      </div>
      <ol className="tg-steps">
        {CLIENT_GAUGE_STEPS.map((step, i) => (
          <li key={step} aria-current={i === current ? "step" : undefined}>
            {t.gauge.steps[step]}
          </li>
        ))}
      </ol>
    </div>
  );
}
