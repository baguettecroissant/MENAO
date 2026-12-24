import type { CSSProperties } from "react";
import type { StaticImageData } from "next/image";
import lettre from "./assets/lettre.avif";
import voletLarge from "./assets/volet-large.avif";
import voletMur from "./assets/volet-mur.avif";
import "./letterbox.css";

const image = (file: StaticImageData) => `url(${file.src})`;

/** La fente ouverte, son volet et l'enveloppe qui tombe dedans, posés au pixel près sur la photo. */
export function Slot({ flap, wideFlap }: { flap: StaticImageData; wideFlap?: StaticImageData }) {
  return (
    <span
      className="lb-slot"
      style={
        {
          "--flap": image(flap),
          "--flap-wide": image(wideFlap ?? flap),
          "--envelope": image(lettre),
        } as CSSProperties
      }
    >
      <span className="lb-hole" />
      <span className="lb-flap" />
      <span className="lb-drop">
        <span className="lb-envelope" />
      </span>
    </span>
  );
}

/** Haut de la page Contact : à l'arrivée, une lettre tombe dans la boîte et le volet se rabat. */
export function PostedLetter() {
  return (
    <div aria-hidden="true" className="sd-picture lb-arrival">
      <div className="sd-photo lb-frame">
        <div className="lb-stage">
          <Slot flap={voletMur} wideFlap={voletLarge} />
        </div>
      </div>
    </div>
  );
}
