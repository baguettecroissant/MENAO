"use client";

import { useEffect } from "react";
import { rememberItem, type RecentItem } from "@/lib/commercial/recent";

/** Garde une fiche ouverte dans « Vus récemment » (F-325, ADR 0511), sur ce téléphone seulement. */
export function RememberSeen({ item }: { item: Omit<RecentItem, "at"> }) {
  const { kind, id, nom, sub } = item;
  useEffect(() => {
    rememberItem({ kind, id, nom, sub });
  }, [kind, id, nom, sub]);
  return null;
}
