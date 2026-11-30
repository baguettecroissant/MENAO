"use client";

import { useMemo, useState, type ReactNode } from "react";
import { EmptyState } from "@/components/empty-state";
import { ProMessagesLayout } from "@/components/messages/pro-messages-layout";
import {
  conversationsKey,
  fetchConversations,
  type ConversationsData,
} from "@/lib/artisan/conversations-data";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import { useSeededQuery } from "@/lib/query/use-seeded-query";
import { createClient } from "@/lib/supabase/client";

/** Un nouveau message relit la liste des conversations (les règles d'accès filtrent). */
const LIVE: readonly LiveTable[] = [{ table: "messages" }];

/**
 * Messages de l'artisan en mode appli (F-209, ADR 0408) : la liste des conversations s'affiche
 * aussitôt depuis le cache (aussi à côté d'une conversation ouverte) et se met à jour en direct.
 */
export function ProMessagesApp({
  artisanId,
  now,
  seed,
  activeId,
  emptyText,
  children,
}: {
  artisanId: string;
  now: Date;
  seed: Promise<ConversationsData>;
  activeId?: string;
  /** Texte affiché quand il n'y a encore aucune conversation (liste seule). */
  emptyText?: string;
  children?: ReactNode;
}) {
  const [supabase] = useState(createClient);
  const key = conversationsKey(artisanId);
  const data = useSeededQuery({ queryKey: key, seed, queryFn: () => fetchConversations(supabase) });
  useLiveRefresh("conversations", artisanId, LIVE, key);
  const avatars = useMemo(() => new Map(Object.entries(data.avatarUrls)), [data.avatarUrls]);

  return (
    <ProMessagesLayout
      rows={data.rows}
      avatarUrls={avatars}
      now={now}
      activeId={activeId}
      empty={
        emptyText && data.rows.length === 0 ? (
          <EmptyState illustration="messages">{emptyText}</EmptyState>
        ) : undefined
      }
    >
      {children}
    </ProMessagesLayout>
  );
}
