import { lazy } from "react";
import { fr } from "@/i18n/fr";
import { titled, type CommercialScreenDef } from "./types";

const terrain = () => import("./screens/terrain-screens");
const prospect = () => import("@/components/commercial/v3/screens/file-screens");
const contacts = () => import("./screens/terrain-contacts-screens");

/**
 * Écrans du groupe « terrain » de l'espace commercial (ADR 0418). La liste des prospects reste à
 * la page du serveur : sa recherche, ses filtres et sa pagination sont faits par la base.
 */
export const terrainScreens: readonly CommercialScreenDef[] = [
  // Menu de l'espace commercial : lu à l'ouverture.
  {
    path: "/commercial",
    title: fr.commercialSpace.metaTitle,
    Screen: lazy(() => terrain().then((m) => ({ default: m.CommercialHomeScreen }))),
    load: terrain,
    view: "accueil",
  },
  {
    path: "/commercial/inscriptions",
    title: titled(fr.commercialField.hub.title),
    Screen: lazy(() => terrain().then((m) => ({ default: m.SignupsScreen }))),
    load: terrain,
    view: "inscriptions",
  },
  // Lus quand leur lien est à l'écran.
  {
    path: "/commercial/inscrire",
    title: titled(fr.commercialField.prepare.title),
    Screen: lazy(() => terrain().then((m) => ({ default: m.PrepareScreen }))),
    load: terrain,
    view: "inscrire",
    onSight: true,
  },
  {
    path: "/commercial/contacts-chauds",
    title: titled(fr.commercialTeam.hot.title),
    Screen: lazy(() => contacts().then((m) => ({ default: m.HotContactsScreen }))),
    load: contacts,
    view: "contacts",
    onSight: true,
  },
  {
    path: "/commercial/contacts-chauds/[id]",
    title: titled(fr.commercialTeam.hot.title),
    Screen: lazy(() => contacts().then((m) => ({ default: m.HotContactScreen }))),
    load: contacts,
    view: "contact",
    onSight: true,
  },
  {
    path: "/commercial/prospects/[id]",
    title: titled(fr.commercialProspects.detail.pageTitle),
    Screen: lazy(() => prospect().then((m) => ({ default: m.ProspectScreen }))),
    load: prospect,
    view: "prospect",
    onSight: true,
  },
];
