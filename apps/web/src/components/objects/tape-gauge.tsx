import { CLIENT_GAUGE_STEPS, clientChantierGauge, type ChantierStatus } from "@menao/core";
import type { CSSProperties } from "react";
import tape from "@/components/assistant/assets/metre.webp";
import { fr } from "@/i18n/fr";
import "./tape-gauge.css";

const t = fr.clientSpace;

/** Le mètre MENAO, tiré jusqu'à `at` % de la ligne. Décor : la légende dessous porte le sens. */
function TapeLine({ at }: { at: number }) {
  return (
    <div aria-hidden="true" className="tg-line">
      {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
      <img src={tape.src} alt="" className="tg-case" />
      <span className="tg-slot">
        <span className="tg-band" style={{ "--at": `${at}%` } as CSSProperties} />
      </span>
    </div>
  );
}

/**
 * Jauge Devis / Signé / Travaux / Réception (`clientChantierGauge`), au mètre ruban (F-353) : le
 * ruban s'arrête au milieu de l'étape en cours, dont le nom est en gras.
 */
export function ChantierGauge({ status }: { status: ChantierStatus }) {
  const current = clientChantierGauge(status);
  if (current === null) return null;
  const steps = CLIENT_GAUGE_STEPS.length;
  return (
    <div role="group" aria-label={t.gauge.label} className="tg">
      <TapeLine at={Math.min(100, ((current + 0.5) / steps) * 100)} />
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

/**
 * Points de l'artisan au mètre ruban (F-354) : le ruban est tiré jusqu'à ses points, chaque niveau
 * est un repère à sa distance.
 */
export function PointsTape({
  points,
  marks,
  label,
  percent,
}: {
  points: number;
  marks: readonly { at: number; name: string; label: string; reached: boolean; now: boolean }[];
  label: string;
  /** Avancement vers le niveau suivant, pour les lecteurs d'écran. */
  percent: number;
}) {
  const end = Math.max(1, ...marks.map((m) => m.at));
  return (
    <div className="tg tg-points">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <TapeLine at={Math.min(100, (points / end) * 100)} />
      </div>
      <ol className="tg-marks">
        {marks.map((m) => (
          <li
            key={m.name}
            data-reached={m.reached || undefined}
            data-now={m.now || undefined}
            style={{ "--at": `${(m.at / end) * 100}%` } as CSSProperties}
          >
            <b>{m.name}</b>
            <span>{m.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
