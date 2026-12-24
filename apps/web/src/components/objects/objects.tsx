import type { ClientTodoKind } from "@menao/core";
import type { CSSProperties } from "react";
import { formatDayMonthAbbr } from "@/lib/format";
import appareil from "./assets/appareil.webp";
import balayette from "./assets/balayette.webp";
import cafe from "./assets/cafe.webp";
import carte from "./assets/carte.webp";
import casque from "./assets/casque.webp";
import chemise from "./assets/chemise.webp";
import cles from "./assets/cles.webp";
import cocarde from "./assets/cocarde.webp";
import colis from "./assets/colis.webp";
import ephemeride from "./assets/ephemeride.webp";
import etoile from "./assets/etoile.webp";
import gant_argent from "./assets/gant-argent.webp";
import gant_or from "./assets/gant-or.webp";
import lettre from "./assets/lettre.webp";
import pinceau from "./assets/pinceau.webp";
import planchette from "./assets/planchette.webp";
import plume from "./assets/plume.webp";
import recu from "./assets/recu.webp";
import reveil from "./assets/reveil.webp";
import signature from "./assets/signature.webp";
import sonnette from "./assets/sonnette.webp";
import terminal from "./assets/terminal.webp";
import "./objects.css";

/**
 * Objets réels des espaces (F-353, ADR 0535) : chacun dit une action, un chiffre ou une liste
 * encore vide. Décor seul, le texte à côté porte le sens.
 */
export const OBJECTS = {
  appareil,
  balayette,
  cafe,
  carte,
  casque,
  chemise,
  cles,
  cocarde,
  colis,
  ephemeride,
  etoile,
  gant_argent,
  gant_or,
  lettre,
  pinceau,
  planchette,
  plume,
  recu,
  reveil,
  signature,
  sonnette,
  terminal,
} as const;

export type ObjectName = keyof typeof OBJECTS;

/** Objet de chaque action « À faire » : terminal pour payer, stylo pour signer, clés, étoile. */
export const TODO_OBJECTS: Record<ClientTodoKind, ObjectName> = {
  payer_acompte: "terminal",
  payer_demarrage: "terminal",
  payer_solde: "terminal",
  signer_devis: "signature",
  valider_reception: "cles",
  confirmer_levee: "cles",
  donner_avis: "etoile",
};

/** Les trois temps d'une demande : décrire, choisir ses artisans, recevoir les devis. */
export const STEP_OBJECTS: readonly ObjectName[] = ["planchette", "carte", "signature"];

export function RealObject({
  name,
  className = "size-12",
}: {
  name: ObjectName;
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={`so ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
      <img src={OBJECTS[name].src} alt="" />
    </span>
  );
}

/** Coche tracée au crayon bleu du chantier. */
export function PencilTick({ className = "w-5" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 22" className={`so-tick ${className}`}>
      <path d="M3 12.4c2 1.8 3.7 3.8 5.1 6.1C11.3 11.8 15.5 6.6 21 3.2" />
      <path d="M3.4 12.9c1.7 1.7 3.4 3.5 4.7 5.4" />
    </svg>
  );
}

/** Feuille d'éphéméride au jour du rendez-vous ; blanche sans rendez-vous. */
export function DayLeaf({ iso, className = "w-14" }: { iso: string | null; className?: string }) {
  const [day, month] = iso ? formatDayMonthAbbr(iso).split(" ") : [];
  return (
    <span
      aria-hidden="true"
      className={`so-leaf ${className}`}
      style={{ "--page": `url(${ephemeride.src})` } as CSSProperties}
    >
      {day && (
        <span className="so-leaf-in">
          <b>{day}</b>
          <span>{month}</span>
        </span>
      )}
    </span>
  );
}
