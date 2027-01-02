import type { ClientTodoKind } from "@menao/core";
import type { CSSProperties } from "react";
import { formatDayMonthAbbr } from "@/lib/format";
import appareil from "./assets/appareil.webp";
import attestation from "./assets/attestation.webp";
import balance from "./assets/balance.webp";
import balayette from "./assets/balayette.webp";
import cafe from "./assets/cafe.webp";
import carnet from "./assets/carnet.webp";
import carte from "./assets/carte.webp";
import carte_routiere from "./assets/carte-routiere.webp";
import cartes from "./assets/cartes.webp";
import carton from "./assets/carton.webp";
import casque from "./assets/casque.webp";
import chemise from "./assets/chemise.webp";
import cible from "./assets/cible.webp";
import cles from "./assets/cles.webp";
import cocarde from "./assets/cocarde.webp";
import colis from "./assets/colis.webp";
import combine from "./assets/combine-claire.webp";
import corbeille from "./assets/corbeille.webp";
import coupe from "./assets/coupe.webp";
import ephemeride from "./assets/ephemeride.webp";
import etoile from "./assets/etoile.webp";
import gant_argent from "./assets/gant-argent.webp";
import gant_or from "./assets/gant-or.webp";
import lettre from "./assets/lettre.webp";
import manon from "./assets/manon.webp";
import megaphone from "./assets/megaphone.webp";
import micro from "./assets/micro.webp";
import parapluie from "./assets/parapluie.webp";
import pinceau from "./assets/pinceau.webp";
import planchette from "./assets/planchette.webp";
import plume from "./assets/plume.webp";
import prise from "./assets/prise.webp";
import recu from "./assets/recu.webp";
import reveil from "./assets/reveil.webp";
import sablier from "./assets/sablier.webp";
import signature from "./assets/signature.webp";
import sonnette from "./assets/sonnette.webp";
import tablette from "./assets/tablette.webp";
import telephone from "./assets/telephone.webp";
import terminal from "./assets/terminal.webp";
import "./objects.css";

/**
 * Objets réels des espaces (F-353, ADR 0535) : chacun dit une action, un chiffre ou une liste
 * encore vide. Décor seul, le texte à côté porte le sens.
 */
export const OBJECTS = {
  appareil,
  attestation,
  balance,
  balayette,
  cafe,
  carnet,
  carte,
  carte_routiere,
  cartes,
  carton,
  casque,
  chemise,
  cible,
  cles,
  cocarde,
  colis,
  combine,
  corbeille,
  coupe,
  ephemeride,
  etoile,
  gant_argent,
  gant_or,
  lettre,
  manon,
  megaphone,
  micro,
  parapluie,
  pinceau,
  planchette,
  plume,
  prise,
  recu,
  reveil,
  sablier,
  signature,
  sonnette,
  tablette,
  telephone,
  terminal,
} as const;

export type ObjectName = keyof typeof OBJECTS;

/** Objet de chaque action « À faire » : terminal pour payer, stylo pour signer, clés, étoile. */
export const TODO_OBJECTS: Record<ClientTodoKind, ObjectName> = {
  payer_acompte: "terminal",
  payer_demarrage: "terminal",
  payer_solde: "terminal",
  signer_devis: "signature",
  devis_expire: "sablier",
  signer_avenant: "signature",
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

/** Case d'une liste : cochée au crayon, entourée de bleu si c'est la suivante, vide sinon. */
export function PencilBox({
  state,
  className = "size-6",
}: {
  state: "fait" | "next" | "todo";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`relative block shrink-0 rounded-[0.3125rem] border-2 bg-surface ${className} ${
        state === "next" ? "border-primary ring-4 ring-primary/15" : "border-border-strong"
      }`}
    >
      {state === "fait" && <PencilTick className="absolute -top-[28%] left-0 w-[140%]" />}
    </span>
  );
}

/** Une note en petites cases : autant de cochées au crayon que de points. Le chiffre est à côté. */
export function PencilMarks({ score, max }: { score: number; max: number }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 gap-1.5">
      {Array.from({ length: max }, (_, i) => (
        <PencilBox key={i} state={i < score ? "fait" : "todo"} className="size-4" />
      ))}
    </span>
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
