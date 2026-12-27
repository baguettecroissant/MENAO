"use client";

import { UserRoundPlus } from "lucide-react";
import { useEffect } from "react";
import { focusRing } from "@/components/ui";

/** Laisse la page s'afficher avant que l'iPhone ouvre le contact par-dessus. */
const DELAY_MS = 900;

/**
 * Bouton « Enregistrer le contact » (F-445). Sur iPhone, le contact s'ouvre de lui-même à la première
 * visite : il ne reste qu'à toucher « Enregistrer ». Ailleurs, le fichier serait téléchargé sans
 * prévenir : c'est le bouton qui le demande.
 */
export function SaveContact({ href, label }: { href: string; label: string }) {
  useEffect(() => {
    if (!/iPhone|iPod/.test(navigator.userAgent)) return;
    const key = `contact:${href}`;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {
      return; // Navigation privée stricte : sans mémoire, le contact s'ouvrirait à chaque retour.
    }
    const timer = setTimeout(() => {
      sessionStorage.setItem(key, "1");
      window.location.assign(href);
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [href]);

  return (
    <a
      href={href}
      className={`flex min-h-15 items-center justify-center gap-2.5 rounded-pill bg-foreground px-6 text-[1.0625rem] font-semibold text-surface transition active:scale-[0.98] ${focusRing}`}
    >
      <UserRoundPlus aria-hidden="true" className="size-5.5" />
      {label}
    </a>
  );
}
