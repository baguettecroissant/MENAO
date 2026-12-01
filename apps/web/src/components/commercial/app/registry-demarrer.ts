import { lazy } from "react";
import { fr } from "@/i18n/fr";
import { titled, type CommercialScreenDef } from "./types";

const start = () => import("./screens/demarrer-start");
const guide = () => import("./screens/demarrer-guide");
const training = () => import("./screens/demarrer-training");

/**
 * Écrans du groupe « demarrer » de l'espace commercial (ADR 0418). Le guide n'a pas de vue : son
 * texte est dans son code. Un module de formation ou une rubrique a un titre d'onglet générique.
 */
export const demarrerScreens: readonly CommercialScreenDef[] = [
  // Menu de l'espace : lu à l'ouverture.
  {
    path: "/commercial/demarrer",
    title: titled(fr.commercialField.nav.start),
    Screen: lazy(() => start().then((m) => ({ default: m.StartScreen }))),
    load: start,
    view: "demarrer",
  },
  {
    path: "/commercial/guide",
    title: titled(fr.commercialSpace.guide.title),
    Screen: lazy(() => guide().then((m) => ({ default: m.GuideScreen }))),
    load: guide,
  },
  // Lus quand leur lien est à l'écran. Adresse fixe avant le modèle `guide/[slug]`.
  {
    path: "/commercial/guide/entrainement",
    title: fr.commercialTraining.metaTitle,
    Screen: lazy(() => training().then((m) => ({ default: m.TrainingScreen }))),
    load: training,
    view: "entrainement",
    onSight: true,
  },
  {
    path: "/commercial/guide/[slug]",
    title: titled(fr.commercialSpace.guide.title),
    Screen: lazy(() => guide().then((m) => ({ default: m.GuideSectionScreen }))),
    load: guide,
  },
  {
    path: "/commercial/demarrer/formation/[slug]",
    title: titled(fr.commercialField.start.groups.formation),
    Screen: lazy(() => start().then((m) => ({ default: m.FormationScreen }))),
    load: start,
    view: "formation",
    onSight: true,
  },
];
