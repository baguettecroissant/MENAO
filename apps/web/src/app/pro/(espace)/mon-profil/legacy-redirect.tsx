"use client";

import { useEffect } from "react";
import { PageLoading } from "@/components/page-loading";

/**
 * Anciens liens `/pro/mon-profil` (lot 104, ADR 0447). Le serveur ne voit pas le fragment
 * `#parrainage` des anciens e-mails : le navigateur le lit et choisit la page.
 */
export function LegacyProfileRedirect() {
  useEffect(() => {
    window.location.replace(
      window.location.hash === "#parrainage"
        ? "/pro/partager?onglet=parrainage"
        : "/pro/entreprise",
    );
  }, []);
  return <PageLoading />;
}
