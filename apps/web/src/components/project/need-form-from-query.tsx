"use client";

import { currentTradeCode, normalizePartnerCode } from "@menao/core";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { clearDraft, peekDraft } from "@/lib/project/assistant-draft";
import { clearPhotos, peekPhotos } from "@/lib/project/kept-photos";
import { NeedForm } from "./need-form";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Pré-remplit la saisie depuis l'accueil (?q=…), un raccourci métier (?metier=…), « Redemander
 * un devis » (?artisan=…&depuis=…&nom=…, ADR 0040 : le chantier commun est vérifié par le serveur)
 * ou la fiche publique d'un artisan (?fiche=…&nom=…, ADR 0173 : fiche vérifiée par le serveur).
 * Un lien partenaire (?p=…, F-59) est transmis avec la demande, sans être gardé dans le navigateur.
 * Sinon, la demande préparée par la bulle de l'assistant (ADR 0220).
 */
export function NeedFormFromQuery({
  trades,
  variant,
  homeId,
}: {
  trades: { code: string; label: string }[];
  /** Page /recherche (F-271) : « search » ; espace client, sur l'image de la baie : « cover ». */
  variant?: "page" | "cover" | "search";
  /** « Mes logements » (F-477) : bien de la demande, null pour un autre endroit. */
  homeId?: string | null;
}) {
  const params = useSearchParams();
  // Demande préparée par la bulle de l'assistant (ADR 0220), reprise une seule fois.
  const [draft] = useState(peekDraft);
  useEffect(clearDraft, []);
  // Photos choisies dans la recherche de l'accueil (F-01), reprises une seule fois elles aussi.
  const [photos] = useState(peekPhotos);
  useEffect(clearPhotos, []);
  const q = params.get("q")?.slice(0, 5000) || draft?.description || "";
  // Métiers fusionnés (F-272) : un ancien lien garde le métier gardé.
  const asked = params.get("metier") ?? draft?.trade ?? null;
  const metier = asked ? currentTradeCode(asked) : null;
  const trade = metier && trades.some((t) => t.code === metier) ? metier : null;
  const artisanId = params.get("artisan") ?? "";
  const chantierId = params.get("depuis") ?? "";
  const name = params.get("nom")?.trim().slice(0, 80) ?? "";
  const rehire =
    UUID.test(artisanId) && UUID.test(chantierId) && name ? { artisanId, chantierId, name } : null;
  const ficheId = params.get("fiche") ?? "";
  const fromPage = !rehire && UUID.test(ficheId) && name ? { artisanId: ficheId, name } : null;
  const partnerCode = normalizePartnerCode(params.get("p"));
  return (
    <NeedForm
      key={`${q}|${trade}|${artisanId}|${ficheId}`}
      trades={trades}
      initialText={q}
      initialTrade={trade}
      rehire={rehire}
      fromPage={fromPage}
      partnerCode={partnerCode}
      initialPhotos={photos}
      variant={variant}
      homeId={homeId}
    />
  );
}
