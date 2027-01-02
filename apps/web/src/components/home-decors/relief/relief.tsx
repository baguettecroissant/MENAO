"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import { Breadcrumbs, type Crumb } from "@/components/site/breadcrumbs";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";
import haut from "../assets/relief-haut.avif";
import hautNuit from "../assets/relief-haut-nuit.avif";
import hautProfondeur from "../assets/relief-haut-profondeur.webp";
import large from "../assets/relief-large.avif";
import largeNuit from "../assets/relief-large-nuit.avif";
import largeProfondeur from "../assets/relief-large-profondeur.webp";
import type { GlStage } from "../gl-stage";
import { pictured } from "../../pro-landing/stills";
import { fold, useStage } from "../use-stage";
import { PLACES, type Commune } from "./places";
import type { ReliefView } from "./player";
import "./relief.css";

const t = fr.home.zone;
const about = fr.pages.about;

const VIEWS: Record<ReliefView["key"], ReliefView> = {
  wide: { key: "wide", size: [1536, 1024], day: large, night: largeNuit, depth: largeProfondeur },
  tall: { key: "tall", size: [1024, 1536], day: haut, night: hautNuit, depth: hautProfondeur },
};
/** Longueur de la scène, en hauteurs d'écran. */
const LENGTH = 1.5;
/** Le ciel en haut du bloc, de l'après-midi à la nuit, puis la mer (voir pro-landing/edges.tsx). */
const SKY = "#4e88c5 #2e5591 #14285f #14285f #14285f #1b2b58 #0d1a35 #020b2a #020b2a";
/** La même photo sans animation, de nuit, du haut en bas. */
const NIGHT = "#072c66 #3e59a1 #091d3b #0b1829 #2c2324 #3f2b2f #01112a #020b2a";
/** La mer, sous la barre d'adresse. */
const SEA = "#020b2a";

/**
 * Un nom au bout d'un fil à plomb : longueur du fil en % de l'image (vers le haut s'il est négatif)
 * et côté du nom. Sur téléphone, seules les villes qui ont un second réglage portent leur nom.
 * `rim` : tout au bord de la vue, coupée quand l'écran est moins large que l'image.
 */
type Tag = readonly [length: number, align: "start" | "center" | "end"];
const TAGS: Readonly<Record<string, { wide: Tag; tall?: Tag; main?: boolean; rim?: boolean }>> = {
  "06088": { wide: [-14, "center"], tall: [6.4, "center"], main: true }, // Nice
  "06083": { wide: [-10.5, "center"], tall: [7.2, "end"], main: true }, // Menton
  "06004": { wide: [13, "start"], tall: [7.2, "center"], main: true }, // Antibes
  "06029": { wide: [6, "end"], tall: [5.6, "center"], main: true }, // Cannes
  "06069": { wide: [-11.5, "center"], tall: [-6.4, "center"], main: true }, // Grasse
  "06123": { wide: [10, "start"] }, // Saint-Laurent-du-Var
  "06027": { wide: [14, "start"] }, // Cagnes-sur-Mer
  "06161": { wide: [14.4, "start"] }, // Villeneuve-Loubet
  "06155": { wide: [8.6, "center"] }, // Vallauris
  "06079": { wide: [-9, "start"], rim: true }, // Mandelieu-la-Napoule
  "06030": { wide: [-9.6, "end"] }, // Le Cannet
  "06085": { wide: [-10, "start"] }, // Mougins
  "06157": { wide: [-10, "center"] }, // Vence
  "06033": { wide: [-10.5, "center"] }, // Carros
  "06012": { wide: [-9.5, "center"] }, // Beausoleil
};

/**
 * « Où intervient MENAO ? » (ADR 0264) : la Côte d'Azur vue du ciel, avec son vrai trait de
 * côte. Au défilement, le soir tombe puis la lumière part de Nice : chaque commune s'allume et prend
 * son nom, qui mène à la liste des villes. Sans animation : la même vue, de nuit, noms compris.
 * `breadcrumbs` : la scène ouvre la page des villes, et chaque nom descend à sa commune.
 */
export function Relief({
  communes,
  id = "home-zone",
  breadcrumbs,
}: {
  communes: readonly Commune[];
  id?: string;
  breadcrumbs?: readonly Crumb[];
}) {
  const block = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLUListElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const [reach, setReach] = useState(0);

  const places = communes.flatMap((commune) => {
    const place = PLACES[commune.code_insee];
    const tag = TAGS[commune.code_insee];
    return place && tag ? [{ ...commune, place, tag }] : [];
  });
  const spots = useRef(places.map(({ place }) => place));

  useStage(block, (p) => {
    progress.current = p;
  });
  useEffect(() => {
    const root = block.current!;
    if (!("live" in root.dataset)) {
      root.dataset.edgeTop = NIGHT;
      return;
    }
    let player: GlStage | null = null;
    let gone = false;
    let asked = false;
    const still = async (clean?: () => void) => {
      await pictured(root.querySelector<HTMLImageElement>('[data-hour="night"] > img')!);
      if (gone) return;
      fold(root, () => {
        clean?.();
        root.dataset.still = "";
        root.dataset.edgeTop = NIGHT;
      });
    };
    const start = async () => {
      const { startRelief } = await import("./player");
      if (gone) return;
      player = startRelief({
        host: host.current!,
        map: map.current!,
        text: text.current!,
        views: VIEWS,
        places: spots.current,
        progress: () => progress.current,
        onReach: setReach,
        onReady: () => {
          root.dataset.ready = "";
        },
        onFail: still,
      });
    };
    const watch = new IntersectionObserver(
      ([entry]) => {
        const near = Boolean(entry?.isIntersecting);
        if (near && !asked) {
          asked = true;
          start().catch(() => still());
        } else if (near) player?.resume();
        else player?.pause();
      },
      { rootMargin: "90% 0px" },
    );
    watch.observe(root);
    return () => {
      gone = true;
      watch.disconnect();
      player?.stop();
    };
  }, []);

  const link = (slug: string) => `${breadcrumbs ? "" : "/villes"}#${slug}` as AnyRoute;
  const Title = breadcrumbs ? "h1" : "h2";
  const loading = breadcrumbs ? "eager" : "lazy";
  return (
    <section aria-labelledby={id} className={breadcrumbs ? "" : "pt-24 lg:pt-40"}>
      <div
        ref={block}
        className="hr-block"
        data-head="light"
        data-edge-top={SKY}
        data-edge-bottom={SEA}
        style={{ "--length": LENGTH } as CSSProperties}
      >
        <div className="hr-stage">
          <picture className="hr-photo" data-hour="day">
            <source media="(max-aspect-ratio: 1/1)" srcSet={haut.src} />
            <img src={large.src} alt="" loading={loading} decoding="async" />
          </picture>
          <picture className="hr-photo" data-hour="night">
            <source media="(max-aspect-ratio: 1/1)" srcSet={hautNuit.src} />
            <img src={largeNuit.src} alt="" loading={loading} decoding="async" />
          </picture>
          <div ref={host} aria-hidden="true" className="hr-host" />
          <ul ref={map} aria-label={t.communesLabel} className="hr-map">
            {places.map(({ slug, nom, place, tag }) => (
              <li
                key={slug}
                data-place
                data-on={reach >= place.km || undefined}
                data-main={tag.main || undefined}
                data-small={tag.tall ? undefined : ""}
                data-rim={tag.rim || undefined}
                data-align={tag.wide[1]}
                data-align-tall={tag.tall?.[1]}
                className="hr-place"
                style={
                  {
                    "--wx": `${place.wide[0]}%`,
                    "--wy": `${place.wide[1]}%`,
                    "--wl": tag.wide[0],
                    "--tx": `${place.tall[0]}%`,
                    "--ty": `${place.tall[1]}%`,
                    "--tl": tag.tall?.[0] ?? 0,
                  } as CSSProperties
                }
              >
                <span aria-hidden="true" className="hr-dot" />
                <span aria-hidden="true" className="hr-thread" />
                <Link href={link(slug)} className="hr-name">
                  {nom}
                </Link>
              </li>
            ))}
          </ul>
          <div ref={text} className="hr-text">
            {breadcrumbs && <Breadcrumbs items={breadcrumbs} tone="inverse" />}
            <Title id={id} className="hh-title">
              {frenchSpacing(about.areaTitle)}
            </Title>
            <p className="hh-lead">{frenchSpacing(about.area)}</p>
            {!breadcrumbs && (
              <Link href="/villes" className="hr-button group">
                {t.all}
                <ArrowRight
                  aria-hidden="true"
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            )}
          </div>
        </div>
      </div>
      {/* Téléphone : toutes les communes, sous la carte. */}
      <ul aria-label={t.communesLabel} className="hr-list">
        {places.map(({ slug, nom }) => (
          <li key={slug}>
            <Link href={link(slug)} className="hr-chip">
              {nom}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
