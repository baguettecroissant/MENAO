import { lazy } from "react";
import { fr } from "@/i18n/fr";
import { titled, type CommercialScreenDef } from "./types";

const files = () => import("@/components/commercial/v3/screens/file-screens");
const artisans = () => import("./screens/artisans-screens");

/**
 * Fiche artisan, « Mes artisans » et recherche de l'espace commercial (F-325, ADR 0511). La
 * recherche n'a pas de vue : elle interroge la base au fil de la frappe.
 */
export const artisansScreens: readonly CommercialScreenDef[] = [
  {
    path: "/commercial/artisans",
    title: titled(fr.commercialArtisans.title),
    Screen: lazy(() => files().then((m) => ({ default: m.ArtisansScreen }))),
    load: files,
    view: "artisans",
    onSight: true,
  },
  {
    path: "/commercial/artisans/[id]",
    title: titled(fr.commercialArtisans.title),
    Screen: lazy(() => files().then((m) => ({ default: m.ArtisanScreen }))),
    load: files,
    view: "artisan",
  },
  {
    path: "/commercial/recherche",
    title: titled(fr.commercialSearch.title),
    Screen: lazy(() => artisans().then((m) => ({ default: m.SearchScreen }))),
    load: artisans,
  },
];
