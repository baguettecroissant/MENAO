"use client";

import { assistantOf, type Assistant } from "@menao/core";
import { use } from "react";
import femme from "@/components/objects/assets/manon.webp";
import homme from "@/components/objects/assets/manon-homme.webp";
import { ProSpaceContext } from "@/components/pro/app/space-context";

/**
 * L'assistant de l'artisan (F-459, ADR 0623) : la personne choisie une fois, la même à l'écrit et au
 * téléphone. Hors de l'espace (exemples, pages intégrées à l'application) : Manon.
 */
export function useAssistant(): Assistant {
  return assistantOf(use(ProSpaceContext)?.assistant);
}

/** Son portrait, posé comme les objets des espaces. Décor seul : le prénom est écrit à côté. */
export function AssistantFace({ className = "size-12" }: { className?: string }) {
  const { voice } = useAssistant();
  return (
    <span aria-hidden="true" className={`so ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
      <img src={(voice.gender === "m" ? homme : femme).src} alt="" />
    </span>
  );
}
