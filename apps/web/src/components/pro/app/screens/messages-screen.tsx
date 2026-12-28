"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ProMessagesLayout } from "@/components/messages/pro-messages-layout";
import { PageLoading } from "@/components/page-loading";
import { fr } from "@/i18n/fr";
import { conversationsQuery } from "@/lib/artisan/menu-queries";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import { createClient } from "@/lib/supabase/client";
import { useMedia } from "@/lib/use-media";
import { useProSpace } from "../space-context";
import { ConversationScreen } from "./fiche-screens";

/** Un nouveau message relit la liste des conversations (les règles d'accès filtrent). */
const LIVE: readonly LiveTable[] = [{ table: "messages" }];

/** Deux colonnes (lg de Tailwind) : la conversation s'affiche à côté de la liste. */
const TWO_COLUMNS = "(min-width: 64rem)";

/**
 * Messages de l'artisan (F-40), affichés par le navigateur (navigation sans serveur, ADR 0414).
 * Sur ordinateur, la conversation la plus récente est déjà ouverte à côté de la liste (F-454,
 * ADR 0616) ; sur téléphone, la liste seule.
 */
export function MessagesScreen() {
  return useMedia(TWO_COLUMNS) ? <LatestConversation /> : <ConversationList />;
}

function LatestConversation() {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const { data } = useQuery(conversationsQuery(supabase, artisanId));
  if (!data) return <PageLoading />;
  const latest = data.rows[0]?.chantier_id;
  return latest ? <PinnedConversation initial={latest} /> : <ConversationList />;
}

/** La conversation ouverte à l'arrivée reste là, même si un message arrive dans une autre. */
function PinnedConversation({ initial }: { initial: string }) {
  const [id] = useState(initial);
  return <ConversationScreen params={{ id }} />;
}

/** Une conversation par chantier, la plus récente en premier, à jour en direct. */
function ConversationList() {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const [now] = useState(() => new Date());
  const query = conversationsQuery(supabase, artisanId);
  const { data } = useQuery(query);
  useLiveRefresh("conversations", artisanId, LIVE, query.queryKey);
  const avatars = useMemo(() => new Map(Object.entries(data?.avatarUrls ?? {})), [data]);
  if (!data) return <PageLoading />;
  return (
    <ProMessagesLayout
      rows={data.rows}
      avatarUrls={avatars}
      now={now}
      empty={
        data.rows.length === 0 ? (
          <EmptyState illustration="messages">{fr.messages.emptyPro}</EmptyState>
        ) : undefined
      }
    />
  );
}
