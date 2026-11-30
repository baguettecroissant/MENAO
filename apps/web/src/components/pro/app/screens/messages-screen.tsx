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
import { useProSpace } from "../space-context";

/** Un nouveau message relit la liste des conversations (les règles d'accès filtrent). */
const LIVE: readonly LiveTable[] = [{ table: "messages" }];

/**
 * Messages de l'artisan (F-40), affichés par le navigateur (navigation sans serveur, ADR 0414) :
 * une conversation par chantier, la plus récente en premier, à jour en direct.
 */
export function MessagesScreen() {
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
