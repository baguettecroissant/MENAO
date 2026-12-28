import type { CSSProperties } from "react";
import carreleur from "./assets/tools/carreleur.avif";
import carreleurSmall from "./assets/tools/carreleur-small.avif";
import climaticien from "./assets/tools/climaticien.avif";
import climaticienSmall from "./assets/tools/climaticien-small.avif";
import couvreur from "./assets/tools/couvreur.avif";
import couvreurSmall from "./assets/tools/couvreur-small.avif";
import electricien from "./assets/tools/electricien.avif";
import electricienSmall from "./assets/tools/electricien-small.avif";
import etancheur from "./assets/tools/etancheur.avif";
import etancheurSmall from "./assets/tools/etancheur-small.avif";
import facadier from "./assets/tools/facadier.avif";
import facadierSmall from "./assets/tools/facadier-small.avif";
import macon from "./assets/tools/macon.avif";
import maconSmall from "./assets/tools/macon-small.avif";
import menuisier from "./assets/tools/menuisier.avif";
import menuisierSmall from "./assets/tools/menuisier-small.avif";
import paysagiste from "./assets/tools/paysagiste.avif";
import paysagisteSmall from "./assets/tools/paysagiste-small.avif";
import peintre from "./assets/tools/peintre.avif";
import peintreSmall from "./assets/tools/peintre-small.avif";
import plaquiste from "./assets/tools/plaquiste.avif";
import plaquisteSmall from "./assets/tools/plaquiste-small.avif";
import plombier from "./assets/tools/plombier.avif";
import plombierSmall from "./assets/tools/plombier-small.avif";
import serrurier from "./assets/tools/serrurier.avif";
import serrurierSmall from "./assets/tools/serrurier-small.avif";
import terrassier from "./assets/tools/terrassier.avif";
import terrassierSmall from "./assets/tools/terrassier-small.avif";
import { RealObject } from "./objects";
import "./trade-tools.css";

/**
 * Outils et pièces de chaque métier (F-354, ADR 0536), posés sur un enduit clair : trois colonnes,
 * deux rangées. Ils tiennent la place de la photo tant que le chantier n'en a pas.
 */
const SHEETS: Record<string, { large: string; small: string }> = {
  carreleur: { large: carreleur.src, small: carreleurSmall.src },
  climaticien: { large: climaticien.src, small: climaticienSmall.src },
  couvreur: { large: couvreur.src, small: couvreurSmall.src },
  electricien: { large: electricien.src, small: electricienSmall.src },
  etancheur: { large: etancheur.src, small: etancheurSmall.src },
  facadier: { large: facadier.src, small: facadierSmall.src },
  macon: { large: macon.src, small: maconSmall.src },
  menuisier: { large: menuisier.src, small: menuisierSmall.src },
  paysagiste: { large: paysagiste.src, small: paysagisteSmall.src },
  peintre: { large: peintre.src, small: peintreSmall.src },
  plaquiste: { large: plaquiste.src, small: plaquisteSmall.src },
  plombier: { large: plombier.src, small: plombierSmall.src },
  serrurier: { large: serrurier.src, small: serrurierSmall.src },
  terrassier: { large: terrassier.src, small: terrassierSmall.src },
};

const COLUMNS = 3;
const ROWS = 2;

/** Même dossier, même outil : la case (ou la rangée, parfois en miroir) vient de l'identifiant. */
function cell(seed: string, show: "one" | "two" | "row" | "all") {
  let sum = 7;
  for (const letter of seed) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  if (show === "all") return { at: 0.5, row: 0, mirror: false };
  if (show === "row") return { at: 0.5, row: sum % ROWS, mirror: (sum >> 1) % 2 === 1 };
  const col = sum % COLUMNS;
  return {
    at: show === "two" ? col % 2 : col / (COLUMNS - 1),
    row: Math.floor(sum / COLUMNS) % ROWS,
    mirror: false,
  };
}

/**
 * Un outil du métier dans une vignette, deux dans une grande carte, la rangée dans une couverture.
 * Décor seul : le titre et le métier sont écrits à côté.
 */
export function TradeTools({
  trade,
  seed,
  show = "one",
  className = "size-14 rounded-xl",
}: {
  trade: string | null | undefined;
  /** Identifiant du chantier ou de la demande. */
  seed: string;
  /** `all` : les deux rangées, pour la vignette carrée en tête d'une fiche (F-454). */
  show?: "one" | "two" | "row" | "all";
  className?: string;
}) {
  const sheet = trade ? SHEETS[trade] : undefined;
  const { at, row, mirror } = cell(seed, show);
  return (
    <span
      aria-hidden="true"
      data-mirror={mirror ? "" : undefined}
      data-all={show === "all" ? "" : undefined}
      className={`tt ${className}`}
      style={{ "--at": String(at), "--row": String(row) } as CSSProperties}
    >
      {sheet ? (
        // eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4)
        <img src={show === "one" ? sheet.small : sheet.large} alt="" decoding="async" />
      ) : (
        <RealObject name="casque" className="tt-blank" />
      )}
    </span>
  );
}
