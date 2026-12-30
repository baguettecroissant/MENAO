"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import "./before-after.css";

const t = fr.showcase;

/** L'avant et l'après sur la même image (F-490), au doigt, à la souris ou aux flèches du clavier. */
export function BeforeAfter({
  before,
  after,
  title,
  className = "",
}: {
  before: string;
  after: string;
  title: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(50);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setHint(true);
        seen.disconnect();
      },
      { threshold: 0.6 },
    );
    seen.observe(element);
    return () => seen.disconnect();
  }, []);

  return (
    <div
      ref={box}
      className={`ba ${className}`}
      data-hint={hint ? "" : undefined}
      style={{ "--cut": `${cut}%` } as CSSProperties}
    >
      {/* eslint-disable @next/next/no-img-element -- images non optimisées (règle 13) */}
      <img src={after} alt={t.afterAlt(title)} loading="lazy" decoding="async" draggable={false} />
      <img
        src={before}
        alt={t.beforeAlt(title)}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="ba-before"
      />
      {/* eslint-enable @next/next/no-img-element */}
      <span aria-hidden="true" className="ba-tag left-3" data-off={cut < 18 ? "" : undefined}>
        {t.before}
      </span>
      <span aria-hidden="true" className="ba-tag right-3" data-off={cut > 82 ? "" : undefined}>
        {t.after}
      </span>
      <span aria-hidden="true" className="ba-line">
        <span className="ba-knob">
          <ChevronLeft className="-mr-1 size-5" strokeWidth={2.4} />
          <ChevronRight className="-ml-1 size-5" strokeWidth={2.4} />
        </span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={cut}
        aria-label={t.slider(title)}
        aria-valuetext={t.sliderValue(cut)}
        onPointerDown={() => setHint(false)}
        onChange={(e) => {
          setHint(false);
          setCut(Number(e.target.value));
        }}
      />
    </div>
  );
}

/** Sans photo d'avant, l'après seul. */
export function ShowcaseImage({
  before,
  after,
  title,
  className = "",
}: {
  before: string | null;
  after: string;
  title: string;
  className?: string;
}) {
  if (before) {
    return <BeforeAfter before={before} after={after} title={title} className={className} />;
  }
  return (
    <div className={`ba ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- images non optimisées (règle 13) */}
      <img src={after} alt={t.afterAlt(title)} loading="lazy" decoding="async" />
    </div>
  );
}
