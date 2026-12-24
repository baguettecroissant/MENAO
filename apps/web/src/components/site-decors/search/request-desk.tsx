"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { TABLE, WIDE } from "./analysis-table";
import "../../pro-landing/landing.css";
import "./request-desk.css";

/**
 * Suite d'une recherche pour un visiteur (F-07, F-09, F-11, F-348) : la table de l'écran d'analyse
 * reste, immobile, et tout s'y pose sur papier : la fiche à vérifier, les artisans trouvés, la
 * demande à envoyer. Les classes `rq-…` des pages et des composants ne changent d'allure qu'ici :
 * les mêmes étapes, ouvertes depuis l'espace client, gardent la leur.
 */
export function RequestDesk({ children }: { children: ReactNode }) {
  // La fiche d'un artisan n'est pas sur la table : on est devant chez lui (F-358).
  const onTable = !/\/artisans\/[^/]+$/.test(usePathname());
  return (
    <div
      className={onTable ? "rd-page" : "front-page flex flex-1 flex-col"}
      {...(onTable && {
        "data-head": "light",
        "data-opening": "light",
        "data-edge-top": "#351909",
      })}
    >
      {onTable && (
        <picture className="rd-wood">
          <source media={WIDE} srcSet={TABLE.wide} />
          <img src={TABLE.tall} alt="" fetchPriority="high" />
        </picture>
      )}
      {children}
    </div>
  );
}
