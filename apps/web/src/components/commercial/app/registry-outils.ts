import { lazy } from "react";
import { fr } from "@/i18n/fr";
import { titled, type CommercialScreenDef } from "./types";

const screens = () => import("./screens/outils-screen");

/** « Outils » du menu de l'espace commercial (F-506), lu à l'ouverture. */
export const outilsScreens: readonly CommercialScreenDef[] = [
  {
    path: "/commercial/outils",
    title: titled(fr.commercialField.tools.title),
    Screen: lazy(() => screens().then((m) => ({ default: m.ToolsScreen }))),
    load: screens,
    view: "outils",
  },
];
