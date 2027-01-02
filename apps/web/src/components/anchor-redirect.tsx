"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { AnyRoute } from "@/lib/route";

/**
 * Ancien lien à ancre dont le contenu a déménagé (grand rangement, F-332, ADR 0515) : l'ancre
 * ne parvient pas au serveur, le navigateur fait le renvoi (`#logo` de la fiche, `#emails` des
 * notifications).
 */
export function AnchorRedirect({ anchor, to }: { anchor: string; to: string }) {
  const router = useRouter();
  useEffect(() => {
    if (window.location.hash === `#${anchor}`) router.replace(to as AnyRoute);
  }, [anchor, to, router]);
  return null;
}
