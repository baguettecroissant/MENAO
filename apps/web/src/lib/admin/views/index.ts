import "server-only";
import { argentLoaders } from "./argent";
import { artisansLoaders } from "./artisans";
import { equipeLoaders } from "./equipe";
import { pilotageLoaders } from "./pilotage";
import type { AdminViewKind } from "./specs";
import { suiviLoaders } from "./suivi";
import type { AdminInput, AdminLoader, AdminSpace } from "./types";

/** Toutes les lectures de l'administration, par nom de vue (ADR 0419). */
export const ADMIN_LOADERS = {
  ...suiviLoaders,
  ...artisansLoaders,
  ...argentLoaders,
  ...equipeLoaders,
  ...pilotageLoaders,
};

// Chaque vue décrite (specs) a sa lecture, et inversement.
ADMIN_LOADERS satisfies Record<AdminViewKind, AdminLoader>;
({}) as Record<keyof typeof ADMIN_LOADERS, unknown> satisfies Record<AdminViewKind, unknown>;
({}) as Record<AdminViewKind, unknown> satisfies Record<keyof typeof ADMIN_LOADERS, unknown>;

export type AdminViews = {
  [K in AdminViewKind]: Awaited<ReturnType<(typeof ADMIN_LOADERS)[K]>>;
};

export function loadAdminView<K extends AdminViewKind>(
  space: AdminSpace,
  kind: K,
  input: AdminInput,
): Promise<AdminViews[K]> {
  const load = ADMIN_LOADERS[kind] as (
    space: AdminSpace,
    input: AdminInput,
  ) => Promise<AdminViews[K]>;
  return load(space, input);
}
