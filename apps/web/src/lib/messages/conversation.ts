import "server-only";
import { conversationBlock, type ConversationBlock } from "@menao/core";
import type { ConversationMessage } from "@/components/messages/conversation";
import { fr } from "@/i18n/fr";
import { signedUrlMap } from "@/lib/chantier/storage";
import { formatDayFull, formatDayTime, formatTime } from "@/lib/format";
import type { createClient } from "@/lib/supabase/server";
import { mustRead } from "@/lib/supabase/must-read";

type Client = Awaited<ReturnType<typeof createClient>>;
const parisDay = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });

/** « Aujourd'hui », « Hier » ou la date complète, à l'heure de Paris. */
export function dayLabel(iso: string, now: Date): string {
  const day = parisDay.format(new Date(iso));
  if (day === parisDay.format(now)) return fr.messages.today;
  if (day === parisDay.format(new Date(now.getTime() - 86_400_000))) return fr.messages.yesterday;
  return formatDayFull(iso);
}

/** Blocage entre les deux parties du chantier (F-344), vu par la personne connectée. */
export async function loadConversationBlock(
  supabase: Client,
  chantierId: string,
): Promise<ConversationBlock> {
  const { data } = await supabase.rpc("conversation_block_state", { p_chantier_id: chantierId });
  return conversationBlock(data?.[0]);
}

const SLOT_STATES = ["ouvert", "choisi", "remplace", "expire"] as const;
const slotState = (v: string | null) =>
  (SLOT_STATES as readonly string[]).includes(v ?? "") ? (v as (typeof SLOT_STATES)[number]) : null;

/** Messages chargés à l'ouverture, puis à chaque « Voir les messages précédents » (F-330). */
export const CONVERSATION_PAGE = 60;

export type ConversationPage = { messages: ConversationMessage[]; hasOlder: boolean };

/**
 * Messages d'une conversation (F-40) pour l'affichage : contenu des messages masqués retiré par
 * la base (chantier_messages), pièces jointes et vocaux servis par URL signées (1 h). Par pages
 * (F-330) : les plus récents, ou ceux envoyés avant `before`. Notes internes de l'entreprise et
 * créneaux proposés compris (F-331).
 */
export async function loadConversation(
  supabase: Client,
  chantierId: string,
  before: string | null = null,
): Promise<ConversationPage> {
  const data = await mustRead(() =>
    supabase.rpc("chantier_messages", {
      p_chantier_id: chantierId,
      ...(before ? { p_before: before } : {}),
      p_limit: CONVERSATION_PAGE + 1,
    }),
  );
  const all = data ?? [];
  const hasOlder = all.length > CONVERSATION_PAGE;
  const rows = hasOlder ? all.slice(1) : all;
  const urls = await signedUrlMap(
    supabase,
    "message-attachments",
    rows.map((r) => r.storage_path),
  );
  const now = new Date();
  return {
    hasOlder,
    messages: rows.map((r) => ({
      id: r.message_id,
      mine: r.mine === true,
      kind: r.kind,
      body: r.body,
      url: r.storage_path ? (urls.get(r.storage_path) ?? null) : null,
      hidden: r.hidden,
      read: r.read_at !== null,
      day: dayLabel(r.created_at, now),
      time: formatTime(r.created_at),
      author: r.author_name,
      at: r.created_at,
      durationSeconds: r.duration_seconds ?? null,
      slots: (r.slots ?? []).map((iso) => ({ iso, label: formatDayTime(iso) })),
      chosenSlot: r.chosen_slot ? formatDayTime(r.chosen_slot) : null,
      slotState: slotState(r.slot_state),
    })),
  };
}
