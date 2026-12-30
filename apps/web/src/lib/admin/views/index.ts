import "server-only";
import type { TeamAccess } from "@menao/core";
import { argentLoaders } from "./argent";
import { adminDemoActive } from "../demo";
import { artisansLoaders } from "./artisans";
import { ADMIN_DEMO_VIEWS } from "./demo";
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

export async function loadAdminView<K extends AdminViewKind>(
  space: AdminSpace,
  kind: K,
  input: AdminInput,
): Promise<AdminViews[K]> {
  // Mode démonstration (ADR 0423) : exemples fictifs pour les écrans qui en ont, sans lire la base.
  const demo = ADMIN_DEMO_VIEWS[kind] as
    ((input: AdminInput, access: TeamAccess) => AdminViews[K]) | undefined;
  if (demo && (await adminDemoActive())) return demo(input, space);
  const load = ADMIN_LOADERS[kind] as (
    space: AdminSpace,
    input: AdminInput,
  ) => Promise<AdminViews[K]>;
  return load(space, input);
}
