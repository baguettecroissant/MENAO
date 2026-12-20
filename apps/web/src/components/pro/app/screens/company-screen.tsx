"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageLoading } from "@/components/page-loading";
import { CompanyView } from "@/components/pro/company-view";
import { fr } from "@/i18n/fr";
import { companyQuery } from "@/lib/artisan/menu-queries";
import { isSavedSetting } from "@/lib/artisan/settings-paths";

/**
 * « Mon entreprise » (lot 104, ADR 0447), affiché par le navigateur (navigation sans serveur,
 * ADR 0413). Au retour d'un réglage enregistré (`?enregistre=zone`, F-332, ADR 0515), un message
 * discret, puis l'adresse est nettoyée pour qu'il ne revienne pas.
 */
export function CompanyScreen() {
  const { data } = useQuery(companyQuery);
  const saved = useSearchParams().get("enregistre");
  const [notice] = useState(() => (isSavedSetting(saved) ? fr.pro.company.saved[saved] : null));
  useEffect(() => {
    if (saved === null) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("enregistre");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [saved]);
  if (!data) return <PageLoading />;
  return <CompanyView company={data.company} notice={notice} />;
}
