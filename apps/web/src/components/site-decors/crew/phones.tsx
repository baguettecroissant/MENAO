import type { CSSProperties } from "react";
import { InView } from "../../pro-landing/in-view";
import "./phones.css";

/** Écrans de l'espace commercial (lot 79) : 840 × 1732, fond transparent. */
const SHOTS = ["prospects", "code", "resultats"] as const;
/** Celui du milieu passe en premier sur téléphone. */
const ORDER = [1, 0, 2] as const;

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
          {ORDER.map((rank, i) => (
            <li
              key={SHOTS[rank]}
              data-rank={rank}
              className="tp-phone"
              style={{ "--d": 120 + i * 140 } as CSSProperties}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
              <img
                src={`/images/recrutement/ecrans/${SHOTS[rank]}.webp`}
                alt={phones[rank]?.alt ?? ""}
                width={840}
                height={1732}
                loading="lazy"
                decoding="async"
              />
              <b>{phones[rank]?.caption}</b>
            </li>
          ))}
        </ul>
      </div>
    </InView>
  );
}
