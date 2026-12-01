import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadChantierView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.chantier.tabs.suivi} — MENAO` };

/**
 * Vue d'un chantier côté client (F-12). Affiché par le navigateur (ADR 0417) : la page vérifie le compte et envoie la fiche au
 * cache ; la base ne renvoie rien aux autres comptes.
 */
export default async function Page({ params }: PageProps<"/mon-espace/chantiers/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const session = await clientPageSession(`/mon-espace/chantiers/${id}`);
  return (
    <Seed
      queryKey={clientKey("chantier", id)}
      seed={loadChantierView(session, id)}
      family={CLIENT_KEY}
    />
  );
}
