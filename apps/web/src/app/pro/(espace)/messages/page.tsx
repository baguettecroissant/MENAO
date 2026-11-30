import type { Metadata } from "next";
import { ProMessagesApp } from "@/components/pro/app/messages-app";
import { fr } from "@/i18n/fr";
import { fetchConversations } from "@/lib/artisan/conversations-data";
import { requireProSpace } from "@/lib/artisan/space";

const t = fr.messages;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Messages de l'artisan (F-40) : une conversation par chantier, la plus récente en premier ;
 * en grand écran, la conversation s'ouvre à côté (ADR 0249). Mode appli (ADR 0408) : la page
 * n'attend pas la liste, envoyée ensuite au cache du navigateur.
 */
export default async function ProMessagesPage() {
  const { supabase, artisanId } = await requireProSpace();
  return (
    <ProMessagesApp
      artisanId={artisanId}
      now={new Date()}
      seed={fetchConversations(supabase)}
      emptyText={t.emptyPro}
    />
  );
}
