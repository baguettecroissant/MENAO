"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { rememberList } from "@/lib/admin/last-list";
import { adminQuery } from "@/lib/admin/queries";
import { adminViewSpec, pickSearch, type AdminViewKind } from "@/lib/admin/views/specs";

/**
 * Vue d'un écran de l'administration (ADR 0419), pour les paramètres d'adresse en cours (filtre,
 * recherche, page). En changeant de filtre, la liste précédente reste affichée
 * (`isPlaceholderData`) le temps de lire la nouvelle.
 */
export function useAdminView<K extends AdminViewKind>(kind: K, id?: string) {
  const params = useSearchParams();
  const spec = adminViewSpec(kind);
  const search = pickSearch(spec.search, params);
  // Liste consultée : gardée pour être montrée à côté d'une fiche (ADR 0422).
  const isList = !id && spec.search !== undefined;
  useEffect(() => {
    if (isList) rememberList(kind, search);
  }, [isList, kind, search]);
  return useQuery({ ...adminQuery(kind, id, search), placeholderData: keepPreviousData });
}
