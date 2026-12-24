"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { ease, span, useStage } from "../../home-decors/use-stage";
import enveloppe from "../assets/enveloppe.webp";
import cordeHaut from "../assets/corde-haut.avif";
import cordeLarge from "../assets/corde-large.avif";
import { ScenePicture } from "../scene-picture";
import "./clothesline.css";

const t = fr.pages.guarantees;
const flow = t.paymentFlow;

/** Mesures relevées sur chaque photo : les deux poulies, et la largeur de l'enveloppe. */
const LINES = {
  wide: { size: [1536, 1024], from: [369, 652], to: [1169, 652], letter: 236, sag: 46 },
  tall: { size: [1024, 1536], from: [310, 819], to: [708, 819], letter: 186, sag: 30 },
} as const;
type Line = (typeof LINES)[keyof typeof LINES];

/** L'enveloppe sur sa photo : places des pinces en largeur, et du fil en hauteur. */
const RATIO = enveloppe.height / enveloppe.width;
const PEGS = [0.1024, 0.9025] as const;
const GRIP = 0.23;

/** Où en est l'enveloppe à ces instants de la traversée : elle passe chez Stripe, puis repart. */
const travel = (p: number) => 0.5 * ease(span(p, 0, 0.42)) + 0.5 * ease(span(p, 0.52, 1));

/**
 * Pose l'enveloppe et tend le fil : elle pèse au milieu, penche avec lui, et se balance quand elle
 * accélère. `u` : sa place entre les deux poulies ; `swing` : son balancement, en radians.
 */
function hang(svg: SVGSVGElement, line: Line, u: number, swing: number) {
  const [x0, y0] = line.from;
  const [x1, y1] = line.to;
  const half = line.letter / 2;
  const margin = half + 26;
  const x = x0 + margin + (x1 - x0 - 2 * margin) * u;
  const share = (x - x0) / (x1 - x0);
  const y = y0 + (y1 - y0) * share + line.sag * 4 * share * (1 - share);
  const slope = Math.atan((line.sag * 4 * (1 - 2 * share)) / (x1 - x0)) + swing;
  const peg = (at: number) => {
    const reach = (at - 0.5) * line.letter;
    return [x + reach * Math.cos(slope), y + reach * Math.sin(slope)] as const;
  };
  const [a, b] = [peg(PEGS[0]), peg(PEGS[1])];
  const between = (p: readonly [number, number], q: readonly [number, number], drop: number) =>
    `Q${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2 + drop).toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  const path = `M${x0} ${y0}${between([x0, y0], a, 5)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}${between(b, [x1, y1], 5)}`;
  svg.querySelectorAll("[data-rope]").forEach((rope) => rope.setAttribute("d", path));
  svg
    .querySelector("[data-letter]")!
    .setAttribute(
      "transform",
      `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${((slope * 180) / Math.PI).toFixed(3)})`,
    );
}

/** Une poulie de laiton, tenue au garde-corps. */
function Pulley({
  at,
  side,
  brass,
}: {
  at: readonly [number, number];
  side: 1 | -1;
  brass: string;
}) {
  return (
    <g transform={`translate(${at[0]} ${at[1]}) scale(${side} 1)`}>
      <path d="M-2 -20L-26 -12M-2 20L-26 26" stroke="#1c1b1d" strokeWidth="5" />
      <circle r="17" fill="#4d3510" />
      <circle r="16" fill={`url(#${brass})`} />
      <circle r="10.5" fill="none" stroke="#6b4a16" strokeWidth="1.6" />
      <circle r="4" fill="#3a2a10" />
    </g>
  );
}

function Rope({ line, name }: { line: Line; name: keyof typeof LINES }) {
  const [x0, y0] = line.from;
  const [x1, y1] = line.to;
  const height = line.letter * RATIO;
  const brass = `cl-brass-${name}`;
  return (
    <svg
      aria-hidden="true"
      data-line={name}
      viewBox={`0 0 ${line.size[0]} ${line.size[1]}`}
      className="cl-rope"
      fill="none"
    >
      <radialGradient id={brass} cx="36%" cy="28%" r="78%">
        <stop offset="0" stopColor="#ffeeb4" />
        <stop offset=".38" stopColor="#d9a441" />
        <stop offset=".78" stopColor="#8d5f1c" />
        <stop offset="1" stopColor="#5b3a0e" />
      </radialGradient>
      <path
        d={`M${x0} ${y0 - 16}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + 2} ${x1} ${y1 - 16}`}
        stroke="#efe5cf"
        strokeWidth="3.4"
        opacity="0.85"
      />
      <path data-rope="" stroke="#7f6b45" strokeWidth="6.4" strokeLinejoin="round" />
      <path data-rope="" stroke="#f1e7d2" strokeWidth="4.6" strokeLinejoin="round" />
      <path
        data-rope=""
        stroke="#b39c70"
        strokeWidth="4.6"
        strokeDasharray="1.6 4.2"
        strokeLinejoin="round"
        opacity="0.7"
      />
      <Pulley at={[x0, y0 - 8]} side={1} brass={brass} />
      <Pulley at={[x1, y1 - 8]} side={-1} brass={brass} />
      <g data-letter="">
        <image
          href={enveloppe.src}
          x={-line.letter / 2}
          y={-height * GRIP}
          width={line.letter}
          height={height}
          className="cl-letter"
        />
      </g>
    </svg>
  );
}

/**
 * Le trajet de l'argent (F-03) : une enveloppe va de votre fenêtre à celle de l'artisan sur une corde
 * à linge, comme dans les ruelles de Nice. Elle avance au défilement ; sans animation, elle est à
 * mi-chemin.
 */
export function Clothesline() {
  const block = useRef<HTMLDivElement>(null);
  const goal = useRef(0);

  useEffect(() => {
    const lines = [...block.current!.querySelectorAll<SVGSVGElement>("[data-line]")];
    const place = (u: number, swing: number) =>
      lines.forEach((svg) => hang(svg, LINES[svg.dataset.line as keyof typeof LINES], u, swing));
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return place(0.5, 0);

    let [at, speed, swing, turn] = [travel(goal.current), 0, 0, 0];
    let frame = 0;
    let last = 0;
    place(at, 0);
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      let dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      for (; dt > 0; dt -= 1 / 120) {
        const d = Math.min(dt, 1 / 120);
        const push = (goal.current - at) * 90 - speed * 17;
        speed += push * d;
        at += speed * d;
        turn += (-swing * 34 - turn * 2.1 - push * 0.16) * d;
        swing += turn * d;
      }
      place(at, Math.max(-0.3, Math.min(0.3, swing)));
    };
    const watch = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (!entry?.isIntersecting) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    });
    watch.observe(block.current!);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  useStage(block, (progress) => {
    goal.current = travel(span(progress, 0.06, 0.8));
    const stage = block.current!.firstElementChild as HTMLElement;
    stage.dataset.stop =
      goal.current < 0.2
        ? "you"
        : goal.current < 0.7
          ? "stripe"
          : goal.current < 0.93
            ? ""
            : "artisan";
    stage.toggleAttribute("data-paid", goal.current > 0.93);
  });

  return (
    <div ref={block} className="cl-block">
      <div className="cl-stage" data-stop="you">
        <div className="cl-frame">
          <div className="cl-picture">
            <ScenePicture
              shot={{ wide: cordeLarge, tall: cordeHaut }}
              className="cl-photo"
              photoClassName="cl-photo"
            />
            <Rope line={LINES.wide} name="wide" />
            <Rope line={LINES.tall} name="tall" />
          </div>
        </div>
        <h2 id="guarantees-payment-title" className="hh-title cl-title">
          {frenchSpacing(t.paymentTitle)}
        </h2>
        <div role="img" aria-label={flow.label} className="cl-stops">
          {(
            [
              ["you", flow.you, flow.youDetail],
              ["stripe", flow.stripe, flow.stripeDetail],
              ["artisan", flow.artisan, flow.artisanDetail],
            ] as const
          ).map(([key, name, detail], i) => (
            <p key={key} aria-hidden="true" data-key={key} style={{ "--i": i } as CSSProperties}>
              <strong>{name}</strong>
              {detail}
            </p>
          ))}
        </div>
        <p className="cl-zero">{frenchSpacing(flow.menao)}</p>
      </div>
    </div>
  );
}
