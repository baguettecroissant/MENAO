import "server-only";
import { ADMIN_KEY, adminKey } from "@/lib/admin/queries";
import { Seed } from "@/lib/query/seed";
import { loadAdminView } from ".";
import { adminViewSpec, parseSearch, pickSearch, type AdminViewKind } from "./specs";
import type { AdminSpace } from "./types";

/**
 * Page de l'administration affichée par le navigateur (ADR 0419) : après sa garde, la page envoie
 * la vue de son adresse au cache (paramètres de recherche retenus par la vue compris). Après un
 * enregistrement, les autres écrans de l'administration sont marqués à relire.
 */
export function AdminSeed({
  space,
  kind,
  id,
  searchParams,
}: {
  space: AdminSpace;
  kind: AdminViewKind;
  id?: string;
  searchParams?: Readonly<Record<string, string | string[] | undefined>>;
}) {
  const search = pickSearch(adminViewSpec(kind).search, searchParams ?? {});
  return (
    <Seed
      queryKey={adminKey(kind, id, search)}
      seed={loadAdminView(space, kind, { id, search: parseSearch(search) })}
      family={ADMIN_KEY}
    />
  );
}
