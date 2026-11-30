import { conversationClosed } from "@menao/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Conversation } from "@/components/messages/conversation";
import { ProConversationPane } from "@/components/messages/pro-messages-layout";
import { ProMessagesApp } from "@/components/pro/app/messages-app";
import { fr } from "@/i18n/fr";
import { getChantierDetail } from "@/lib/artisan/chantiers";
import { fetchConversations } from "@/lib/artisan/conversations-data";
import { requireProSpace } from "@/lib/artisan/space";
import { loadConversation } from "@/lib/messages/conversation";

const t = fr.messages;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Conversation de l'artisan avec le client d'un chantier (F-40) ; en grand écran, la liste des
 * conversations reste à gauche (ADR 0249), servie depuis le cache du navigateur (ADR 0408).
 */
export default async function ProConversationPage({ params }: PageProps<"/pro/messages/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, artisanId } = await requireProSpace();
  // Liste des conversations : envoyée au cache sans faire attendre la page (ADR 0408).
  const conversations = fetchConversations(supabase);
  const [c, messages, { rows, avatarUrls }] = await Promise.all([
    getChantierDetail(supabase, id),
    loadConversation(supabase, id),
    conversations,
  ]);
  if (!c) notFound();
  const clientName =
    [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") ||
    fr.pro.followUp.yourClientFallback;
  const current = rows.find((r) => r.chantier_id === id);
  return (
    <ProMessagesApp artisanId={artisanId} now={new Date()} seed={conversations} activeId={id}>
      <ProConversationPane
        chantierHref={`/pro/chantiers/${id}`}
        title={c.chantier.title}
        otherName={clientName}
        avatar={current?.other_avatar_path ? (avatarUrls[current.other_avatar_path] ?? null) : null}
        phone={c.client.phone ?? null}
      >
        <Conversation
          chantierId={id}
          otherName={clientName}
          messages={messages}
          closed={conversationClosed(c.chantier.status)}
        />
      </ProConversationPane>
    </ProMessagesApp>
  );
}
