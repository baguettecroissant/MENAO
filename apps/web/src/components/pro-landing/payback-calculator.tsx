"use client";

import { subscriptionPayback } from "@menao/core";
import { useId, useRef, useState } from "react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { ClipBoard } from "../site-decors/paper";
import "../site-decors/enamel.css";
import bois from "./plans/assets/bois.avif";
import { PencilRing } from "./plans/pencil";
import { type ToolDemo, useToolDemo } from "./plans/tool-demo";
import { ToolSlider } from "./plans/tool-slider";
import { Rolling } from "./rolling";
import "./landing.css";
import "./plans/plans.css";
import "./plans/workbench.css";

const t = fr.pro.landing.calculator;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const JOB = { min: 1000, max: 20000, step: 500, rest: 4500, via: [12000, 2500] } as const;
const MARGIN = { min: 10, max: 50, step: 5, rest: 25, via: [45, 15] } as const;

type Plan = { code: string; nom: string; monthlyCents: number; recommandee: boolean };

/**
 * Calculateur de rentabilité de /pro/formules (ADR 0265) : la marge d'un chantier moyen comparée
 * au prix mensuel de la formule (calcul dans @menao/core). Aucune promesse de volume de demandes.
 * Posé sur un établi (F-348) : on tire le mètre, on règle le niveau, le compte s'écrit sur la feuille.
 * Tant que personne n'y a touché, une main le montre (F-440).
 * TODO(legal) : faire relire le libellé et la note.
 */
export function PaybackCalculator({ id, plans }: { id: string; plans: readonly Plan[] }) {
  const [code, setCode] = useState(
    () => plans.find((plan) => plan.recommandee)?.code ?? plans[0]?.code ?? "",
  );
  const [job, setJob] = useState<number>(JOB.rest);
  const [margin, setMargin] = useState<number>(MARGIN.rest);
  const ids = useId();
  const tools = useRef<HTMLDivElement>(null);
  const jobTrack = useRef<HTMLDivElement>(null);
  const marginTrack = useRef<HTMLDivElement>(null);
  const demos: readonly ToolDemo[] = [
    { ...JOB, track: jobTrack, set: setJob },
    { ...MARGIN, track: marginTrack, set: setMargin },
  ];
  const { active, stop, grab } = useToolDemo(tools, demos);
  const plan = plans.find((p) => p.code === code) ?? plans[0];
  if (!plan) return null;
  const result = subscriptionPayback(plan.monthlyCents, job * 100, margin);
  const answer = result
    ? result.kind === "every"
      ? t.every(result.months)
      : t.perMonth(result.jobs)
    : "";

  return (
    <section
      aria-labelledby={id}
      data-head="wall"
      className="wb-bench"
      style={{ backgroundImage: `url(${bois.src})` }}
    >
      <div className="pl-grow wb-wrap">
        <div className="wb-words">
          <p className="wb-eyebrow">{t.eyebrow}</p>
          <h2 id={id} className="fo-title">
            {frenchSpacing(t.title)}
          </h2>
          <p className="wb-lead">{frenchSpacing(t.text)}</p>
        </div>
        <div ref={tools} className="wb-tools">
          {plans.length > 1 && (
            <div role="group" aria-label={t.plan} className="wb-plans">
              {plans.map((p) => (
                <button
                  key={p.code}
                  type="button"
                  aria-pressed={p.code === plan.code}
                  onClick={() => {
                    stop();
                    setCode(p.code);
                  }}
                  className="enamel"
                >
                  {p.nom}
                </button>
              ))}
            </div>
          )}
          <ToolSlider
            id={`${ids}-job`}
            tool="tape"
            label={t.job}
            value={job}
            display={`${euros.format(job)} HT`}
            min={JOB.min}
            max={JOB.max}
            step={JOB.step}
            onChange={(next) => {
              stop(0);
              setJob(next);
            }}
            trackRef={jobTrack}
            demo={active === 0}
            grab={grab(0)}
          />
          <ToolSlider
            id={`${ids}-margin`}
            tool="level"
            label={t.margin}
            value={margin}
            display={`${margin} %`}
            min={MARGIN.min}
            max={MARGIN.max}
            step={MARGIN.step}
            onChange={(next) => {
              stop(1);
              setMargin(next);
            }}
            trackRef={marginTrack}
            demo={active === 1}
            grab={grab(1)}
          />
        </div>
        <div className="wb-sheet">
          <ClipBoard>
            {result && (
              <div aria-live={active === null ? "polite" : "off"} className="wb-result">
                <p>
                  <span>{t.marginPerJob}</span>
                  <Rolling
                    value={euros.format(result.marginCents / 100)}
                    proportional
                    className="wb-margin"
                  />
                </p>
                <p>
                  <span>{t.paidBy(plan.nom)}</span>
                  <b className="wb-answer">
                    {answer}
                    <PencilRing key={answer} />
                  </b>
                </p>
              </div>
            )}
            <p className="wb-note">{t.note}</p>
          </ClipBoard>
        </div>
      </div>
    </section>
  );
}
