"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { adminQuery } from "@/lib/admin/queries";
import { adminViewSpec, pickSearch, type AdminViewKind } from "@/lib/admin/views/specs";

/**
 * Vue d'un écran de l'administration (ADR 0419), pour les paramètres d'adresse en cours (filtre,
 * recherche, page). En changeant de filtre, la liste précédente reste affichée
 * (`isPlaceholderData`) le temps de lire la nouvelle.
 */
export function useAdminView<K extends AdminViewKind>(kind: K, id?: string) {
  const params = useSearchParams();
  const search = pickSearch(adminViewSpec(kind).search, params);
  return useQuery({ ...adminQuery(kind, id, search), placeholderData: keepPreviousData });
}
