import type { CSSProperties } from "react";
import bandeCle from "./assets/cle-bande.avif";
import cle from "./assets/cle.avif";
import medaillon from "./assets/medaillon.avif";
import bandeSacoche from "./assets/sacoche-bande.avif";
import sacoche from "./assets/sacoche.avif";
import { Ceiling } from "../pro-landing/edges";
import { EdgeBands } from "./edge-bands";
import "../pro-landing/landing.css";
import "./access.css";

/** La clé qu'on tourne chez soi ; la sacoche de l'artisan, posée devant la même porte. */
const PHOTOS = {
  key: { wide: cle, strip: bandeCle, top: "#0a305c" },
  bag: { wide: sacoche, strip: bandeSacoche, top: "#07325a" },
} as const;

/**
 * La porte bleue des pages de connexion et d'inscription (F-228) : à droite de la fiche sur grand
 * écran, en bande au-dessus d'elle sur téléphone. Au bout de la clé, le porte-clés MENAO se balance
 * à l'arrivée, puis à chaque étape (`data-step`).
 */
export function AccessPhoto({ photo }: { photo: keyof typeof PHOTOS }) {
  const { wide, strip, top } = PHOTOS[photo];
  return (
    <>
      <div className="ac-photo" data-edge-top={top} style={{ "--top": top } as CSSProperties}>
        <div className="ac-box">
          <picture>
            <source media="(min-width: 64rem)" srcSet={wide.src} />
            <img src={strip.src} alt="" fetchPriority="high" decoding="async" className="ac-shot" />
          </picture>
        </div>
        <Ceiling color={top} />
      </div>
      {photo === "key" && (
        <div className="ac-fob" aria-hidden="true">
          <div className="ac-box">
            <img src={medaillon.src} alt="" decoding="async" className="ac-tag" />
          </div>
        </div>
      )}
      <EdgeBands />
    </>
  );
}
