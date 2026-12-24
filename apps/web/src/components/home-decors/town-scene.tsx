"use client";

import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import { CityScene, type SceneDecor } from "../decors/city/city-scene";
import accueil from "./assets/ecran-accueil.webp";
import artisans from "./assets/ecran-artisans.webp";
import besoin from "./assets/ecran-besoin.webp";
import devis from "./assets/ecran-devis.webp";
import suivi from "./assets/ecran-suivi.webp";
import { TOWN_POSTERS, TOWN_STILLS } from "./town-stills";

const TOWN: SceneDecor = {
  posters: TOWN_POSTERS,
  stills: TOWN_STILLS,
  color: "#1c50b4",
  edges: {
    top: ["#1949aa", "#1846a6", "#1a3d8c", "#1b3173", "#1b2f6e", "#071034"],
    bottom: ["#3f8389", "#7e7a62", "#847059", "#8a674d", "#7d593e", "#22304f"],
  },
  // Écrans du particulier, dans l'ordre du récit ; le premier est redessiné en direct.
  screens: [besoin, artisans, devis, suivi, accueil].map((image) => image.src),
  load: async () => {
    const [{ startCity }, { TOWN_STORY }] = await Promise.all([
      import("../decors/city/player"),
      import("./town"),
    ]);
    return (options) => startCity(options, TOWN_STORY);
  },
};

/** La ville en 3D du haut de l'accueil, avec le récit du particulier. */
export function TownScene({ children }: { children: ReactNode }) {
  return (
    <CityScene decor={TOWN} cards={fr.home.storyCards}>
      {children}
    </CityScene>
  );
}
