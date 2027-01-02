"use client";

import { SOFTWARE_PATH } from "@menao/core";
import type { Route } from "next";
import { useState, type ReactNode } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pro.software.door;

type Door = {
  title: string;
  text: string;
  /** Page du logiciel, avec le code du conseiller. */
  href: Route;
  show: string;
  /** Feuille de partage du téléphone, sinon le lien est copié ; null sans code. */
  share: (() => void) | null;
  shareLabel: string;
};

/**
 * Le logiciel seul, en second recours (F-515, ADR 0674) : l'artisan a déjà trop de travail et refuse
 * les chantiers. Deux écrans le montrent, chacun avec son dessin.
 */
export function SoftwareDoor({
  code,
  children,
}: {
  code: string | null;
  children: (door: Door) => ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const href = (code ? `/p/${code}/logiciel` : SOFTWARE_PATH) as AnyRoute;
  const share = async () => {
    const url = new URL(href, window.location.origin).href;
    try {
      if (navigator.share) return await navigator.share({ url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Partage refermé : rien à dire.
    }
  };
  return children({
    title: t.title,
    text: frenchSpacing(t.text),
    href,
    show: t.show,
    share: code ? () => void share() : null,
    shareLabel: copied ? t.copied : t.share,
  });
}
