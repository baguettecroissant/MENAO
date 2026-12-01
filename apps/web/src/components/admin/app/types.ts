import type { BaseScreen } from "@/components/app/screens";
import type { AdminAccess } from "@/lib/admin/views/access";
import type { AdminViewKind } from "@/lib/admin/views/specs";

/**
 * Écran de l'administration affiché par le navigateur (navigation sans serveur, ADR 0419) : son
 * adresse, son titre, son code et la vue qu'il affiche. Son accès est celui de sa vue (ou
 * `access` pour un écran sans données).
 */
export type AdminScreenDef = BaseScreen & {
  view?: AdminViewKind;
  access?: AdminAccess;
  /** Lu d'avance seulement quand son lien est à l'écran (sinon à l'ouverture de l'espace). */
  onSight?: true;
  /** Jamais lu d'avance (lecture lourde) : lu à l'ouverture, toujours sans page du serveur. */
  ahead?: false;
};
