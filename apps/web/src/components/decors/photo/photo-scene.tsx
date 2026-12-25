"use client";

import { BadgeCheck, Camera, Check, MapPin, Signature } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import demande from "../assets/ecran-demande.webp";
import demandes from "../assets/ecran-demandes.webp";
import dictee from "../assets/ecran-dictee.webp";
import encaisse from "../assets/ecran-encaisse.webp";
import lignes from "../assets/ecran-lignes.webp";
import palmes from "../assets/palmes.webp";
import { EdgeFades, FirstBands, followEdges } from "../../pro-landing/edges";
import { delay } from "../../pro-landing/stills";
import { followBeats } from "../beats";
import "../beats.css";
import { hasGraphics } from "../graphics";
import { FADE, liveDecor } from "../life";
import type { CardSpec } from "../city/cards";
import type { Scene } from "./views";

const SCREENS = [demandes, demande, dictee, lignes, encaisse].map((image) => image.src);
const ICONS = {
  request: MapPin,
  signed: Signature,
  paid: Check,
  verified: BadgeCheck,
  photo: Camera,
} as const;

/**
 * Photo en place pendant que les textes défilent devant elle (F-348). Même principe que `CityScene` :
 * chaque enfant marqué `data-beat` est un temps du récit. Image fixe au premier affichage, puis photo
 * animée, ou simple changement de lumière si la personne a demandé moins de mouvement ; image fixe
 * seulement si l'appareil ne suit pas. Le bloc qui suit doit porter `-mt-[100svh]`.
 */
export function PhotoScene({
  scene,
  cards,
  clock,
  tones,
  children,
}: {
  scene: Scene;
  cards: readonly CardSpec[];
  /** Heure de l'écran verrouillé, ajouté après les autres écrans. */
  clock: string;
  /** Couleur du texte à chaque temps : elle règle le voile posé sur la photo. */
  tones: readonly ("ink" | "light")[];
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const still = useRef<HTMLImageElement>(null);
  const [live, setLive] = useState(false);
  const [beat, setBeat] = useState(0);
  /** Carte montrée près du téléphone ; -1 : aucune. */
  const [open, setOpen] = useState(-1);

  useEffect(() => {
    const block = root.current;
    const target = host.current;
    const pin = anchor.current;
    const image = still.current;
    if (!block || !target || !pin || !image) return;
    const tale = followBeats(block);
    const tint = followEdges(block, scene.edges);
    /** Place dans le récit, et si la photo se voit. */
    let at = 0;
    let shown = true;

    const follow = () => {
      const { p, out, ...place } = tale.follow();
      at = p;
      shown = !out;
      // Le voile suit le texte affiché, même sans photo animée : il reste lisible.
      setBeat(Math.round(p));
      tint.move(p, place);
    };
    const measure = () => {
      tale.measure();
      follow();
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(block);
    addEventListener("scroll", follow, { passive: true });

    const shape = matchMedia("(max-aspect-ratio: 1/1)");
    const life = hasGraphics()
      ? liveDecor({
          target,
          async start(light, wanted) {
            const { startPhoto } = await import("./player");
            if (!wanted()) return null;
            return startPhoto({
              host: target,
              anchor: pin,
              still: image,
              view: shape.matches ? scene.tall : scene.wide,
              screens: SCREENS,
              leaves: palmes.src,
              clock,
              calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
              light,
              at: () => at,
              progress: () => (shown ? at : null),
              onReady() {
                setLive(true);
              },
              // Trop lent : sa dernière image s'efface devant la photo fixe.
              onFail(lost) {
                life?.fell(lost);
                setLive(false);
                follow();
                return lost ? undefined : delay(FADE * 1000);
              },
              onCard: setOpen,
            });
          },
          clear() {
            setLive(false);
            follow();
          },
        })
      : null;
    // L'écran a tourné : l'autre photo prend la place.
    const turn = () => life?.restart();
    shape.addEventListener("change", turn);
    return () => {
      removeEventListener("scroll", follow);
      shape.removeEventListener("change", turn);
      sizes.disconnect();
      life?.stop();
      tint.stop();
      setLive(false);
    };
  }, [scene, clock]);

  const { wide, tall: high } = scene;
  return (
    <div
      ref={root}
      data-tone={tones[beat]}
      className="photo-scene pl-ground relative"
      style={{ "--ground": scene.edges.bottom[0] } as CSSProperties}
    >
      <div
        aria-hidden="true"
        className="photo-stage sticky top-0 h-lvh w-full overflow-hidden bg-[#1c2433]"
      >
        <picture>
          <source media="(max-aspect-ratio: 1/1)" srcSet={high.images.day} />
          <img
            ref={still}
            src={wide.images.day}
            alt=""
            fetchPriority="high"
            decoding="async"
            className="photo-still absolute max-w-none object-cover"
          />
        </picture>
        <div
          ref={host}
          className={`absolute inset-0 transition-opacity duration-300 ${live ? "opacity-100" : "opacity-0"}`}
        />
        <div className="photo-veil pointer-events-none absolute inset-0" />
        <EdgeFades edges={scene.edges} />
        {/* Repère posé au centre du téléphone, mille unités de haut : les cartes le suivent. */}
        <div ref={anchor} className="pointer-events-none absolute top-0 left-0 size-0">
          {cards.map((card, k) => {
            const Icon = ICONS[card.icon];
            return (
              <div
                key={card.title}
                data-on={live && open === k}
                data-card={card.icon}
                className="photo-card absolute flex items-center gap-[26px] rounded-[44px] bg-white/95 py-[26px] pr-[48px] pl-[28px] text-left whitespace-nowrap text-foreground"
              >
                <span
                  className={`flex size-[96px] shrink-0 items-center justify-center rounded-[28px] text-white ${card.icon === "paid" ? "bg-success" : "bg-primary"}`}
                >
                  <Icon className="size-[52px]" strokeWidth={2.25} />
                </span>
                <span className="flex flex-col">
                  <span
                    className={`text-[25px] leading-[1.35] font-semibold ${card.icon === "paid" ? "text-success" : "text-primary-strong"}`}
                  >
                    {card.title}
                  </span>
                  <span className="text-[37px] leading-[1.2] font-bold tracking-[-0.02em]">
                    {card.strong}
                  </span>
                  <span className="text-[25px] leading-[1.4] text-[#4c5568]">{card.soft}</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="relative -mt-[100lvh]">{children}</div>
      <FirstBands edges={scene.edges} />
    </div>
  );
}
