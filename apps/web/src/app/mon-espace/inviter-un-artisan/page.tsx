import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadInviteView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.inviteArtisan.title} — MENAO`,
  robots: { index: false },
};

/**
 * « Invitez votre artisan de confiance » (ADR 0162). Affiché par le navigateur (`InviteScreen`,
 * ADR 0417) : la page vérifie le compte et envoie les invitations au cache.
 */
export default async function InviteArtisanPage() {
  const session = await clientPageSession("/mon-espace/inviter-un-artisan");
  return (
    <Seed queryKey={clientKey("inviter")} seed={loadInviteView(session)} family={CLIENT_KEY} />
  );
}
