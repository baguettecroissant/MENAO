"use client";

import { SOFTWARE_SIGNUP_PATH } from "@menao/core";
import { useEffect, useRef } from "react";
import { SOFTWARE_PAGE as t } from "@/content/logiciel";
import { PAPER_NAMES, startDeskScene } from "./desk-scene-motion";
import { FilmLink } from "./film-link";
import { Phone } from "./phone";
import { SoftwareLink } from "./software-link";

/* eslint-disable @next/next/no-img-element -- images précompressées (spec §4.4) */

/** Photo ou papier, dans sa version paysage ou portrait. */
function Scenic({ name, ...img }: { name: string } & React.ComponentProps<"img">) {
  return (
    <picture>
      <source media="(min-aspect-ratio: 1/1)" srcSet={`/images/logiciel/large-${name}.webp`} />
      <img src={`/images/logiciel/haut-${name}.webp`} alt="" {...img} />
    </picture>
  );
}

/** Ouverture de la page : le tableau de bord du camion se vide dans le téléphone. */
export function DeskScene() {
  const scene = useRef<HTMLElement>(null);
  useEffect(() => (scene.current ? startDeskScene(scene.current) : undefined), []);
  const [first, highlight, last] = t.hero.office;
  return (
    <section ref={scene} className="scene">
      <div className="plateau">
        <div className="photo" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <Scenic key={i} name={String(i)} fetchPriority={i === 0 ? "high" : "low"} />
          ))}
        </div>
        <div className="voile" aria-hidden="true" />

        <div className="mots mots-0">
          <h1>
            <span>{t.hero.clients}</span>{" "}
            <span>
              {first} <em>{highlight}</em> {last}
            </span>
          </h1>
          <p>{t.hero.text}</p>
          <div className="deux">
            <SoftwareLink href={SOFTWARE_SIGNUP_PATH} className="btn">
              {t.try}
            </SoftwareLink>
            <FilmLink />
          </div>
        </div>
        {t.steps.map((step) => (
          <div key={step.title} className="mots">
            <h2>{step.title}</h2>
            <p>{step.text}</p>
          </div>
        ))}
        <div className="mots">
          <h2>{t.done.title}</h2>
        </div>

        <Phone clock="9:41">
          <span className="ouverture">
            <img src="/images/logiciel/logo.svg" alt="" />
          </span>
          {[...t.steps, t.done].map((step) => (
            <img key={step.screen} src={step.screen} alt={step.alt} fetchPriority="low" />
          ))}
        </Phone>
        <div className="vol" aria-hidden="true">
          {PAPER_NAMES.map((name) => (
            <Scenic key={name} name={name} data-paper={name} fetchPriority="low" />
          ))}
        </div>
      </div>
    </section>
  );
}
