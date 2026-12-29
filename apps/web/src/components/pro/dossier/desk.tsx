"use client";

import { usePathname } from "next/navigation";
import keyDoor from "@/components/auth/assets/cle.avif";
import keyStrip from "@/components/auth/assets/cle-bande.avif";
import bag from "@/components/auth/assets/sacoche.avif";
import bagStrip from "@/components/auth/assets/sacoche-bande.avif";
import yard from "@/components/pro/signup/assets/arrivee.avif";
import yardStrip from "@/components/pro/signup/assets/arrivee-bande.avif";
import "./dossier.css";

const PHOTOS = {
  cle: { tall: keyDoor, strip: keyStrip },
  sacoche: { tall: bag, strip: bagStrip },
  cour: { tall: yard, strip: yardStrip },
} as const;

/** La clé à l'accueil, la sacoche quand on remplit, la cour ouverte quand on arrive au bout. */
function photoOf(pathname: string): keyof typeof PHOTOS {
  if (/\/(paiements|essai-valide|demonstration)/.test(pathname)) return "cour";
  if (/\/(entreprise|metiers|zone|documents|attestations|profil)/.test(pathname)) return "sacoche";
  return "cle";
}

/**
 * L'inscription de l'artisan après la création du compte (F-476) : la suite de la porte bleue. Sur
 * téléphone, une bande de photo puis la fiche ; sur ordinateur, la fiche à gauche et la photo à
 * droite. Les classes `ob-…` des étapes ne changent d'allure qu'ici : les mêmes écrans, ouverts
 * depuis « Mon entreprise », gardent la leur.
 */
export function DossierDesk() {
  const name = photoOf(usePathname());
  const photo = PHOTOS[name];
  return (
    <div aria-hidden="true" className="ob-desk" data-photo={name}>
      <picture key={name}>
        <source media="(min-width: 80rem)" srcSet={photo.tall.src} />
        <img src={photo.strip.src} alt="" fetchPriority="high" />
      </picture>
    </div>
  );
}
