"use client";

import { highlightParts } from "@menao/core";
import { Siren } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LogoMark, LogoWordmark } from "@/components/brand/logo";
import pince from "@/components/site-decors/partners/assets/pince.avif";
import ombre from "@/components/site-decors/search/assets/main-ombre.webp";
import { HAND, SCRIBBLE, TABLE, WIDE } from "@/components/site-decors/search/analysis-table";
import { PencilHand } from "@/components/site-decors/search/pencil-hand";
import olivier from "@/components/site-decors/wall/assets/ombre-olivier.webp";
import { fr } from "@/i18n/fr";
import "@/components/site-decors/search/analysis-table.css";

const t = fr.search;
const a = fr.search.analysis;

/** Ce qui a déjà été compris pendant la saisie (ADR 0179), repris sans attendre l'analyse. */
export type AnalysisUnderstanding = {
  trade: string | null;
  city: string | null;
  timing: string | null;
  /** Pièce et surface : soulignées dans la description quand elles y sont. */
  room?: string | null;
  surface?: string | null;
};

/** Rythme des étapes (sans animation) et des « Le saviez-vous ? » (millisecondes). */
const STEP_MS = 1500;
const FACT_MS = 4500;
/** Les quatre étapes de l'analyse ; la dernière reste en cours jusqu'à la réponse. */
const ANALYSIS_STEPS = ["read", "trade", "place", "criteria"] as const;

const drawn = (path: SVGPathElement) => path.style.strokeDashoffset === "0";

/**
 * Écran « Analyse de votre projet en cours » (F-05, F-128, refait pour F-348) : la table d'un artisan
 * vue de dessus. Une main relit la description, souligne ce qu'elle reconnaît, remplit la fiche et
 * coche les étapes ; elle écrit encore quand la réponse arrive. Sans animation pour les personnes
 * qui ont demandé moins de mouvement : la fiche est remplie, les étapes se cochent seules.
 */
export function AnalysisScreen({
  photos = false,
  text = "",
  understood = null,
  urgent = false,
  urgencyExcerpt = null,
  shots = [],
}: {
  photos?: boolean;
  /** Description saisie, relue à l'écran avec les mots repérés. */
  text?: string;
  understood?: AnalysisUnderstanding | null;
  urgent?: boolean;
  /** Mots de la description qui disent l'urgence, surlignés en rouge. */
  urgencyExcerpt?: string | null;
  /** Photos jointes à la demande : posées sur la table (adresses locales). */
  shots?: string[];
}) {
  const [step, setStep] = useState(0);
  const [fact, setFact] = useState(0);
  // Affiché seulement après l'envoi du formulaire : jamais calculé par le serveur.
  const [moving, setMoving] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const scene = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const facts = setInterval(() => setFact((i) => (i + 1) % a.facts.length), FACT_MS);
    return () => clearInterval(facts);
  }, []);

  useEffect(() => {
    if (moving) return;
    const steps = setInterval(
      () => setStep((i) => Math.min(i + 1, ANALYSIS_STEPS.length - 1)),
      STEP_MS,
    );
    return () => clearInterval(steps);
  }, [moving]);

  // La main : lecture, fiche, étapes, puis elle écrit jusqu'à la réponse.
  useEffect(() => {
    const desk = scene.current;
    const node = desk?.querySelector<HTMLElement>(".an-hand");
    const shade = node?.querySelector<HTMLElement>(".an-hand-shade");
    if (!moving || !desk || !node || !shade) return;
    const hand = new PencilHand(desk, node, shade);
    const all = <T extends Element>(what: string) => [...desk.querySelectorAll<T>(what)];
    const ticks = all<SVGPathElement>(".an-tick path");
    const values = all<HTMLElement>(".an-value");
    const text = desk.querySelector<HTMLElement>(".an-words");
    // Une ligne d'écriture sur téléphone, deux sur grand écran.
    const scribble = all<SVGPathElement>(".an-scribble path").filter(
      (path) => path.getBoundingClientRect().width > 0,
    );

    const check = async (n: number) => {
      const tick = ticks[n];
      if (tick && !drawn(tick)) await hand.trace(tick, 210);
      setStep(n + 1);
    };
    const fill = async (row: string) => {
      const value = values.find((v) => v.dataset.row === row);
      if (!value) return;
      if (value.dataset.stamp === undefined) return hand.write(value);
      await hand.go(hand.beside(value));
      value.dataset.stamp = "on";
    };
    const read = async () => {
      if (!text) return hand.wait(600);
      const marks = all<HTMLElement>(".an-words mark");
      const lines = hand.lines(text).slice(0, 5);
      // Texte court ou long, la lecture dure à peu près autant.
      const pace = Math.min(0.7, 850 / lines.reduce((sum, l) => sum + l.right - l.left, 1));
      for (const line of lines) {
        let x = line.left;
        await hand.go({ x, y: line.y }, line === lines[0] ? undefined : 130);
        for (const mark of marks) {
          const box = hand.box(mark);
          if (Math.abs(box.top + box.height / 2 - (line.y - box.height * 0.42)) > box.height / 2)
            continue;
          await hand.follow({ x, y: line.y }, { x: box.left, y: line.y }, pace);
          mark.dataset.seen = "";
          const path = mark.querySelector("path");
          if (path) await hand.trace(path, 170);
          x = box.right;
        }
        await hand.follow({ x, y: line.y }, { x: line.right, y: line.y }, pace);
      }
    };

    const work = async () => {
      for (const path of [...ticks, ...scribble, ...all<SVGPathElement>(".an-words path")])
        path.style.strokeDashoffset = "1.02";
      hand.hide();
      await hand.wait(250);
      await read();
      await check(0);
      await fill("trade");
      await check(1);
      await fill("place");
      await fill("timing");
      await check(2);
      for (;;) {
        for (const word of scribble) await hand.trace(word, 90 + word.getTotalLength() * 4.6);
        await hand.wait(300);
        const page = scribble[0]?.closest<HTMLElement>(".an-scribble");
        if (!page) return;
        page.dataset.worn = "";
        await hand.wait(320);
        for (const word of scribble) word.style.strokeDashoffset = "1.02";
        delete page.dataset.worn;
      }
    };
    // Analyse terminée, les photos partent : la fiche est complète, la main finit de cocher et s'en va.
    const finish = async () => {
      for (const value of values) {
        value.style.clipPath = "none";
        if (value.dataset.stamp !== undefined) value.dataset.stamp = "on";
      }
      for (let n = 0; n < ANALYSIS_STEPS.length; n++) await check(n);
      await hand.leave();
    };
    (photos ? finish() : work()).catch(() => setMoving(false));
    return () => hand.stop();
  }, [moving, photos]);

  const labels = [
    ...ANALYSIS_STEPS.map((key) => a.steps[key]),
    ...(photos ? [a.steps.photos] : []),
  ];
  // Envoi des photos : l'analyse est terminée, seule la dernière étape reste en cours.
  const current = photos ? labels.length - 1 : step;

  const quote = text.trim();
  const parts = highlightParts(quote, [
    { term: urgent ? urgencyExcerpt : null, tone: "urgent" as const },
    ...[
      understood?.trade,
      ...(understood?.trade?.split("/") ?? []),
      understood?.city,
      understood?.room,
      understood?.surface,
    ].map((term) => ({ term, tone: "info" as const })),
  ]);
  const timing = urgent ? t.urgency.button : (understood?.timing ?? null);
  const rows = [
    { key: "trade", label: a.understood.trade, value: understood?.trade },
    { key: "place", label: a.understood.place, value: understood?.city },
    { key: "timing", label: a.understood.timing, value: timing },
  ].filter((row): row is typeof row & { value: string } => Boolean(row.value));

  return createPortal(
    <div
      ref={scene}
      className="an-scene"
      data-moving={moving || undefined}
      data-sending={photos || undefined}
    >
      <picture className="an-wood">
        <source media={WIDE} srcSet={TABLE.wide} />
        <img src={TABLE.tall} alt="" />
      </picture>
      <div className="an-scroll">
        <div className="an-table">
          <div className="an-head">
            <p role="status" className="an-title">
              {photos ? t.uploadingPhotos : t.analyzing}
            </p>
            {urgent && (
              <p className="an-urgent">
                <Siren aria-hidden="true" />
                {t.urgency.searching}
              </p>
            )}
          </div>

          {shots.length > 0 && (
            <div aria-hidden="true" className="an-shots">
              {shots.slice(0, 3).map((src) => (
                // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:)
                <img key={src} src={src} alt="" />
              ))}
            </div>
          )}

          <div className="an-paper an-sheet">
            <span aria-hidden="true" className="an-brand">
              <LogoMark className="h-[1.1em] w-auto" />
              <LogoWordmark className="h-[0.7em] w-auto" />
            </span>
            {quote && (
              <>
                <p className="an-label">{a.yourText}</p>
                <p className="an-words">
                  {parts.map((part, i) =>
                    part.tone ? (
                      <mark key={i} data-tone={part.tone}>
                        {part.text}
                        {part.tone === "info" && (
                          <svg
                            viewBox="0 0 100 10"
                            preserveAspectRatio="none"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path d="M1 6C20 3.4 52 7 99 3.6" pathLength={1} />
                          </svg>
                        )}
                      </mark>
                    ) : (
                      part.text
                    ),
                  )}
                </p>
              </>
            )}
            <p className="an-label">{a.understoodTitle}</p>
            {rows.length > 0 && (
              <dl className="an-rows">
                {rows.map(({ key, label, value }) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>
                      <span
                        className="an-value"
                        data-row={key}
                        data-stamp={key === "timing" && urgent ? "" : undefined}
                      >
                        {value}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <div aria-hidden="true" className="an-pending">
              <span>{a.pending}</span>
              <span className="an-scribble">
                {SCRIBBLE.map((words, i) => (
                  <svg key={i} viewBox="0 0 150 26" fill="none">
                    {words.map((d) => (
                      <path key={d} d={d} pathLength={1} />
                    ))}
                  </svg>
                ))}
              </span>
            </div>
          </div>

          <div className="an-paper an-list">
            <span aria-hidden="true" className="an-shade">
              {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
              <img src={olivier.src} alt="" width={1536} height={1024} />
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
            <img src={pince.src} alt="" width={560} height={280} className="an-clip" />
            <ol>
              {labels.map((label, i) => (
                <li
                  key={label}
                  data-state={i < current ? "done" : i === current ? "active" : "todo"}
                >
                  <span aria-hidden="true" className="an-box">
                    <svg viewBox="0 0 24 22" fill="none" className="an-tick">
                      <path
                        d="M3 12.4c2 1.8 3.7 3.8 5.1 6.1C11.3 11.8 15.5 6.6 21 3.2"
                        pathLength={1}
                      />
                    </svg>
                  </span>
                  {label}
                </li>
              ))}
            </ol>
          </div>

          <div className="an-fact">
            <p className="an-label">{a.factsTitle}</p>
            <p key={fact}>{a.facts[fact]}</p>
          </div>
        </div>
      </div>
      <span aria-hidden="true" className="an-hand">
        {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
        <img src={ombre.src} alt="" className="an-hand-shade" />
        <picture>
          <source media={WIDE} srcSet={HAND.wide} />
          <img src={HAND.tall} alt="" />
        </picture>
      </span>
    </div>,
    document.body,
  );
}
