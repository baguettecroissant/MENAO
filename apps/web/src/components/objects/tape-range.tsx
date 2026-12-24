import type { CSSProperties, ReactNode } from "react";
import lame from "../assistant/assets/lame.webp";
import metre from "../assistant/assets/metre.webp";
import ruban from "../pro-landing/plans/assets/ruban.webp";
import "./tape-range.css";

/**
 * Note de 0 à 100 % au mètre MENAO (F-353) : on tire le boîtier, le ruban se découvre. Le vrai champ
 * `range` est posé dessus, transparent : clavier, doigt et lecteur d'écran comme d'habitude.
 */
export function TapeRange({
  value,
  set,
  children,
}: {
  value: number;
  /** Faux tant que la note n'est pas donnée : le mètre reste pâle. */
  set: boolean;
  /** Le champ `range`, sans habillage. */
  children: ReactNode;
}) {
  return (
    <div className="tr" data-set={set} style={{ "--share": String(value / 100) } as CSSProperties}>
      <span aria-hidden="true" className="tr-shadow">
        <span
          className="tr-ribbon"
          style={{ backgroundImage: `url(${lame.src}), url(${ruban.src})` }}
        />
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
      <img src={metre.src} alt="" width={264} height={264} className="tr-knob" />
      {children}
    </div>
  );
}
