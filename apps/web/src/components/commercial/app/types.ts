import type { BaseScreen } from "@/components/app/screens";
import type { CommercialViewKind } from "@/lib/commercial/views";

/**
 * Écran de l'espace commercial affiché par le navigateur (navigation sans serveur, ADR 0418) : son
 * adresse, son titre, son code et la vue qu'il affiche (aucune pour un écran sans données).
 */
export type CommercialScreenDef = BaseScreen & {
  view?: CommercialViewKind;
  /** Lu d'avance seulement quand son lien est à l'écran (sinon à l'ouverture de l'espace). */
  onSight?: true;
};

export const titled = (name: string) => `${name} — MENAO`;
