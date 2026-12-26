import type { RoomFinishes } from "./plan-takeoff";

/**
 * Pièces qui reçoivent les mêmes revêtements (F-402, ADR 0571) : l'artisan règle « les chambres »
 * ou « les pièces d'eau » d'un geste, et n'ouvre le détail que pour une exception.
 */

/** Une pièce lue sur le plan, une pièce proposée et un sol à choisir ne se mélangent pas. */
export type FinishRoom = { id: string; finishes: RoomFinishes; state: string };

/**
 * Groupes dans l'ordre du relevé, ceux de `first` d'abord (« sol à choisir » : rien à calculer sans
 * réponse). Rend les identifiants des pièces.
 */
export function finishGroups(rooms: readonly FinishRoom[], first?: string): string[][] {
  const groups = new Map<string, { ids: string[]; first: boolean }>();
  for (const { id, finishes, state } of rooms) {
    const { floor, walls, ceiling, tileHeightMm } = finishes;
    const key = [state, floor, walls, ceiling, walls === "faience" ? tileHeightMm : ""].join("|");
    const group = groups.get(key);
    if (group) group.ids.push(id);
    else groups.set(key, { ids: [id], first: state === first });
  }
  const all = [...groups.values()];
  return [...all.filter((g) => g.first), ...all.filter((g) => !g.first)].map((g) => g.ids);
}

/** Valeur commune à toutes les pièces d'un groupe, ou `null` dès que l'une diffère. */
export function sharedValue<T>(values: readonly T[]): T | null {
  const [first] = values;
  return first !== undefined && values.every((value) => value === first) ? first : null;
}
