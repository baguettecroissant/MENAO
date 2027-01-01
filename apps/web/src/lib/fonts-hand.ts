import { Caveat } from "next/font/google";

/** Écriture à la main du livre d'or (F-514), chargée seulement où elle sert. */
export const hand = Caveat({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-hand",
  display: "swap",
  preload: false,
});
