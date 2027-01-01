import { scoreAdvice, scoreSteps, type Scorecard } from "@menao/core";
import { Fragment, type CSSProperties } from "react";
import { fr } from "@/i18n/fr";

const t = fr.advisor.results;

/** L'entonnoir, de la rencontre à l'abonnement, avec le taux entre deux étapes. */
export function RateCard({ now, before }: { now: Scorecard; before: Scorecard }) {
  const steps = scoreSteps(now, before);
  const top = Math.max(1, steps[0]?.value ?? 0, steps[1]?.value ?? 0);
  const advice = scoreAdvice(now);
  return (
    <>
      <div className="card pad fun">
        {steps.map((step, i) => (
          <Fragment key={step.key}>
            {i > 0 && (
              <div className="r">
                {step.rate === null ? (
                  t.tooFew
                ) : (
                  <>
                    <b>{step.rate} %</b>
                    {t.rates[step.key as keyof typeof t.rates]}
                    {step.delta !== null && (
                      <span className={step.delta > 0 ? "up" : step.delta < 0 ? "dn" : ""}>
                        {step.delta === 0 ? t.stable : t.points(step.delta)}
                      </span>
                    )}
                  </>
                )}
              </div>
            )}
            <div
              className="s"
              style={{ "--p": `${Math.max(34, (step.value / top) * 100)}%` } as CSSProperties}
            >
              <b>{step.value}</b>
              {t.steps[step.key]}
            </div>
          </Fragment>
        ))}
      </div>
      {advice && <p>{t.advice[advice]}</p>}
      <p className="muted">{t.rateHint}</p>
    </>
  );
}
