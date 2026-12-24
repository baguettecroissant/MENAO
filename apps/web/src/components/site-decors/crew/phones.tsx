import type { CSSProperties } from "react";
import { ScreenPhone } from "@/components/pro-landing/screen-phone";
import { InView } from "../../pro-landing/in-view";
import code from "./assets/ecran-code.webp";
import semaine from "./assets/ecran-semaine.webp";
import terrain from "./assets/ecran-terrain.webp";
import "./phones.css";

/** Vrais écrans de l'espace commercial (démonstration, données fictives) : 804 × 1748. */
const SHOTS = [terrain, code, semaine] as const;
/** Celui du milieu passe en premier sur téléphone. */
const ORDER = [2, 0, 1] as const;

/** L'outil du conseiller, en main : trois téléphones, qu'on fait glisser sur petit écran. */
export function ToolPhones({
  label,
  phones,
}: {
  label: string;
  phones: readonly { readonly caption: string; readonly alt: string }[];
}) {
  return (
    <InView amount={0.2}>
      <div role="region" aria-label={label} tabIndex={0} className="tp-row">
        <ul>
          {ORDER.map((shot, i) => (
            <li
              key={shot}
              data-place={i}
              className="tp-phone"
              style={{ "--d": 120 + i * 140 } as CSSProperties}
            >
              <ScreenPhone screen={SHOTS[shot]} alt={phones[shot]?.alt ?? ""} className="w-full" />
              <b>{phones[shot]?.caption}</b>
            </li>
          ))}
        </ul>
      </div>
    </InView>
  );
}
