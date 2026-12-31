"use client";

import { ArrowUp, AudioLines, Mic } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pro.landing.manon;

type Card = {
  kind: string;
  title?: string;
  rows?: readonly { label: string; value: string }[];
  totalLabel?: string;
  total?: string;
  text?: string;
  button: string;
  skip?: string;
};
type Demo = { ask: string; answer: string; spoken?: boolean; card?: Card };
const DEMOS: readonly Demo[] = t.demos;

/** Elle réfléchit, puis répond ; la demande suivante part seule tant que rien n'est touché. */
const THINK_MS = 700;
const ANSWER_MS = 1900;
const NEXT_MS = 8200;

function DemoCard({ card }: { card: Card }) {
  return (
    <div className="mn-card mn-pop" data-kind={card.kind}>
      {card.title && <p className="mn-card-title">{card.title}</p>}
      {card.rows && (
        <dl className="mn-rows">
          {card.rows.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
          {card.total && (
            <div className="mn-total">
              <dt>{card.totalLabel}</dt>
              <dd>{card.total}</dd>
            </div>
          )}
        </dl>
      )}
      {card.text && <p className="mn-draft">{card.text}</p>}
      <p className="mn-actions">
        <span>{card.button}</span>
        {card.skip && <span>{card.skip}</span>}
      </p>
    </div>
  );
}

/** Les demandes à toucher et le téléphone où Manon répond, comme dans l'espace de l'artisan. */
export function ManonStage({ portrait }: { portrait: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  /** 2 : tout est affiché (sans script ou mouvement réduit). */
  const [step, setStep] = useState(2);
  const [seen, setSeen] = useState(false);
  const [auto, setAuto] = useState(true);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!root.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setSeen(Boolean(entry?.isIntersecting)),
      { threshold: 0.35 },
    );
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!seen) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers = [
      window.setTimeout(() => setStep(0), 0),
      window.setTimeout(() => setStep(1), THINK_MS),
      window.setTimeout(() => setStep(2), ANSWER_MS),
    ];
    if (auto) {
      timers.push(window.setTimeout(() => setAt((now) => (now + 1) % DEMOS.length), NEXT_MS));
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer));
    // `run` : la même demande touchée deux fois se rejoue.
  }, [seen, auto, at, run]);

  const demo = DEMOS[at];
  if (!demo) return null;
  const face = (
    // eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13)
    <img src={portrait} alt="" width={560} height={560} loading="lazy" decoding="async" />
  );
  return (
    <div ref={root} className="mn-stage" data-auto={(auto && seen) || undefined}>
      <div className="mn-asks">
        <p className="mn-pick">{t.pick}</p>
        <ul>
          {DEMOS.map((item, i) => (
            <li key={item.ask}>
              <button
                type="button"
                aria-pressed={i === at}
                onClick={(event) => {
                  setAuto(false);
                  setAt(i);
                  setRun((n) => n + 1);
                  event.currentTarget.scrollIntoView({
                    behavior: "smooth",
                    block: "nearest",
                    inline: "center",
                  });
                }}
              >
                <span>{frenchSpacing(item.ask)}</span>
                {item.spoken && (
                  <small>
                    <AudioLines aria-hidden="true" />
                    {t.voice}
                  </small>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="mn-phone">
        <div className="mn-screen">
          <span aria-hidden="true" className="mn-island" />
          <div className="mn-bar">
            {face}
            <p>
              <b>{t.name}</b>
              <span>{t.role}</span>
            </p>
          </div>
          <div
            key={`${at}-${run}`}
            className="mn-talk"
            data-step={step}
            aria-live={auto ? "off" : "polite"}
          >
            <p className="mn-ask">{frenchSpacing(demo.ask)}</p>
            {step === 1 && (
              <p className="mn-think mn-pop">
                {face}
                {t.thinking}
              </p>
            )}
            {step === 2 && (
              <>
                <p className="mn-answer mn-pop">{frenchSpacing(demo.answer)}</p>
                {demo.card && <DemoCard card={demo.card} />}
              </>
            )}
          </div>
          {demo.spoken ? (
            <div aria-hidden="true" className="mn-voice" data-on={step === 2 || undefined}>
              <span className="mn-face">{face}</span>
              <b>{step === 2 ? t.speaking : t.thinking}</b>
              <span>{step === 2 ? t.speakingHint : "\u00a0"}</span>
            </div>
          ) : (
            <div aria-hidden="true" className="mn-write">
              <span>{t.write}</span>
              <i>
                <Mic />
              </i>
              <i>
                <ArrowUp />
              </i>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
