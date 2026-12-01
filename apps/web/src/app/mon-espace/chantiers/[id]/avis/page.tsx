import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadReviewView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.review.pageTitle} — MENAO` };

/**
 * Avis du client (F-28). Affiché par le navigateur (ADR 0417) : la page vérifie le compte et envoie la fiche au
 * cache ; la base ne renvoie rien aux autres comptes.
 */
export default async function Page({ params }: PageProps<"/mon-espace/chantiers/[id]/avis">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const session = await clientPageSession(`/mon-espace/chantiers/${id}/avis`);
  return (
    <Seed queryKey={clientKey("avis", id)} seed={loadReviewView(session, id)} family={CLIENT_KEY} />
  );
}
