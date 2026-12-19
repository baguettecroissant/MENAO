import { conversationClosed, isExampleId } from "@menao/core";
import type { Database } from "@menao/db";
import { parseArtisanChantierDetail } from "@menao/validation";
import { fr } from "@/i18n/fr";
import { artisanAvatar } from "./chantiers";
import { formatDayLabel, formatTime } from "./format";
import { publicUrl } from "./project";
import { supabase } from "./supabase";
import { exampleConversation, exampleConversationList } from "./example-data";
import { examplesActive } from "./examples";

type Functions = Database["public"]["Functions"];
type ConversationRow = Functions["my_conversations"]["Returns"][number];

export type ConversationItem = ConversationRow & { avatarUrl: string | null };

/** Liste « Messages » (F-40) : une conversation par chantier, la plus récente en premier. */
export async function loadConversations(): Promise<ConversationItem[] | null> {
  if (examplesActive()) return exampleConversationList();
  const { data, error } = await supabase.rpc("my_conversations");
  if (error) return null;
  return (data ?? []).map((row) => ({ ...row, avatarUrl: artisanAvatar(row.other_avatar_path) }));
}

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Liste « Messages » filtrée sur le téléphone (refonte « Nette », lot 4) : non lus seulement, et
 * recherche dans le nom de l'interlocuteur et le titre du chantier, sans accents ni majuscules.
 */
export function filterConversations<
  T extends Pick<ConversationRow, "other_name" | "title" | "unread">,
>(rows: readonly T[], { query, unreadOnly }: { query: string; unreadOnly: boolean }): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (unreadOnly && row.unread === 0) return false;
    const haystack = fold(`${row.other_name} ${row.title}`);
    return words.every((word) => haystack.includes(word));
  });
}

/** Dernier échange d'un chantier : carte « Messagerie avec … » de la vue de l'artisan (RLS). */
export async function loadConversationPreview(
  chantierId: string,
): Promise<{ lastAt: string | null; unread: number; closed: boolean } | null> {
  if (isExampleId(chantierId)) {
    const row = exampleConversationList().find((c) => c.chantier_id === chantierId);
    return { lastAt: row?.last_at ?? null, unread: row?.unread ?? 0, closed: false };
  }
  const { data, error } = await supabase.rpc("my_conversations");
  if (error) return null;
  const row = (data ?? []).find((item) => item.chantier_id === chantierId);
  return { lastAt: row?.last_at ?? null, unread: row?.unread ?? 0, closed: row?.closed ?? false };
}

export type ConversationMessage = {
  id: string;
  mine: boolean;
  kind: Database["public"]["Enums"]["message_kind"];
  body: string | null;
  /** URL signée (1 h) de la pièce jointe : photo ou document PDF. */
  url: string | null;
  hidden: boolean;
  read: boolean;
  /** « Aujourd'hui », « Hier » ou la date, à l'heure de Paris. */
  day: string;
  time: string;
  /**
   * Auteur quand ce n'est pas soi (ADR 0243) : prénom d'un collègue de l'entreprise, ou
   * « Prénom (Entreprise) » d'un membre de l'équipe vu par le client.
   */
  author?: string | null;
  /** Date ISO d'envoi : borne de la page précédente (F-330). */
  at?: string;
};

export type Conversation = {
  title: string;
  otherName: string;
  /** Prénom du client (« Écrire à Thomas… »), ou nom de l'artisan vu par le client. */
  shortName: string;
  avatarUrl: string | null;
  /** Téléphone de l'interlocuteur, déjà lu avec le chantier (bouton « Appeler »), sinon null. */
  phone: string | null;
  /** Vue du chantier de l'utilisateur : côté client, ou côté artisan. */
  chantierPath: `/chantier/${string}` | `/pro-chantier/${string}`;
  /** Lecture seule : chantier annulé ou devis refusé. */
  closed: boolean;
  messages: ConversationMessage[];
  /** Messages plus anciens que la première page (F-330). */
  hasOlder?: boolean;
  /**
   * Devis envoyé, dans le fil comme sur le site (F-263) ; `position` : nombre de messages écrits
   * avant son envoi.
   */
  quote?: ThreadQuote | null;
};

export type ThreadQuote = {
  id: string;
  numero: string;
  signed: boolean;
  validUntil: string | null;
  totalCents: number;
  position: number;
  /** Date ISO d'envoi du devis : sa place quand des pages plus anciennes s'ajoutent (F-330). */
  at?: string;
};

/** Interlocuteur et chantier : vus par le client (son artisan), sinon par l'artisan (son client). */
async function conversationParty(chantierId: string, artisan: boolean) {
  if (artisan) {
    const { data } = await supabase.rpc("artisan_chantier_detail", { p_chantier_id: chantierId });
    const c = parseArtisanChantierDetail(data);
    if (!c) return null;
    const otherName = [c.client.first_name, c.client.last_name].filter(Boolean).join(" ");
    return {
      title: c.chantier.title,
      otherName,
      shortName: c.client.first_name || otherName,
      // Photo du client (ADR 0360), donnée avec la fiche du chantier.
      avatarUrl: c.client.avatar_path ? publicUrl("avatars", c.client.avatar_path) : null,
      phone: c.client.phone,
      chantierPath: `/pro-chantier/${chantierId}` as const,
      closed: conversationClosed(c.chantier.status),
    };
  }
  const { data: rows } = await supabase.rpc("particulier_chantiers", {
    p_chantier_id: chantierId,
  });
  const c = rows?.[0];
  if (!c) return null;
  return {
    title: c.title,
    otherName: c.artisan_name,
    shortName: c.artisan_name,
    avatarUrl: artisanAvatar(c.artisan_avatar_path),
    phone: c.artisan_phone || null,
    chantierPath: `/chantier/${chantierId}` as const,
    closed: conversationClosed(c.status),
  };
}

/** Messages chargés à l'ouverture, puis à chaque « Voir les messages précédents » (F-330). */
export const CONVERSATION_PAGE = 60;

/**
 * Conversation d'un chantier (F-40), comme sur le site, entre le client et son artisan : contenu
 * des messages masqués retiré par la base (chantier_messages), pièces jointes par URL signées.
 */
export async function loadConversation(
  chantierId: string,
  artisan: boolean,
): Promise<Conversation | null> {
  if (isExampleId(chantierId)) return exampleConversation(chantierId);
  const [party, { data: messages }, { data: quotes }] = await Promise.all([
    conversationParty(chantierId, artisan),
    supabase.rpc("chantier_messages", {
      p_chantier_id: chantierId,
      p_limit: CONVERSATION_PAGE + 1,
    }),
    // Le devis dans le fil, des deux côtés : dernière version envoyée.
    supabase
      .from("quotes")
      .select("id, numero, status, sent_at, valid_until, total_ttc_cents")
      .eq("chantier_id", chantierId)
      .in("status", ["envoye", "signe"])
      .order("version", { ascending: false })
      .limit(1),
  ]);
  if (!party) return null;
  const all = messages ?? [];
  const hasOlder = all.length > CONVERSATION_PAGE;
  const list = hasOlder ? all.slice(1) : all;
  const sent = quotes?.[0];
  const quote: ThreadQuote | null =
    sent?.numero && sent.sent_at
      ? {
          id: sent.id,
          numero: sent.numero,
          signed: sent.status === "signe",
          validUntil: sent.valid_until,
          totalCents: sent.total_ttc_cents,
          position: list.filter((m) => m.created_at <= (sent.sent_at ?? "")).length,
          at: sent.sent_at,
        }
      : null;
  return { ...party, quote, hasOlder, messages: await toMessages(list) };
}

type MessageRow = Database["public"]["Functions"]["chantier_messages"]["Returns"][number];

/** Lignes de chantier_messages pour l'affichage : pièces jointes par URL signées (1 h). */
async function toMessages(list: MessageRow[]): Promise<ConversationMessage[]> {
  const paths = [...new Set(list.flatMap((m) => (m.storage_path ? [m.storage_path] : [])))];
  const { data: signed } = paths.length
    ? await supabase.storage.from("message-attachments").createSignedUrls(paths, 3600)
    : { data: [] };
  const urls = new Map(
    (signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])),
  );
  const now = new Date();
  return list.map((m) => ({
    id: m.message_id,
    mine: m.mine === true,
    kind: m.kind,
    body: m.body,
    url: m.storage_path ? (urls.get(m.storage_path) ?? null) : null,
    hidden: m.hidden,
    read: m.read_at !== null,
    day: formatDayLabel(m.created_at, now),
    time: formatTime(m.created_at),
    author: m.author_name,
    at: m.created_at,
  }));
}

/** Page précédente (F-330) : messages envoyés avant `before`, null en cas d'échec. */
export async function loadOlderMessages(
  chantierId: string,
  before: string,
): Promise<{ messages: ConversationMessage[]; hasOlder: boolean } | null> {
  if (isExampleId(chantierId)) return { messages: [], hasOlder: false };
  const { data, error } = await supabase.rpc("chantier_messages", {
    p_chantier_id: chantierId,
    p_before: before,
    p_limit: CONVERSATION_PAGE + 1,
  });
  if (error || !data) return null;
  const hasOlder = data.length > CONVERSATION_PAGE;
  return { hasOlder, messages: await toMessages(hasOlder ? data.slice(1) : data) };
}

/** Erreur de la base affichable telle quelle (règle métier, droit refusé), sinon générique. */
const messageError = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

/** F-40 : message texte (send_message : droits, longueur, 30 envois par minute au plus). */
export async function sendMessage(chantierId: string, body: string): Promise<string | null> {
  const { error } = await supabase.rpc("send_message", {
    p_chantier_id: chantierId,
    p_body: body,
  });
  return error ? messageError(error) : null;
}

/** Conversation affichée : messages de l'artisan lus, e-mail groupé en attente annulé. */
export async function markConversationRead(chantierId: string): Promise<void> {
  if (isExampleId(chantierId)) return;
  await supabase.rpc("mark_conversation_read", { p_chantier_id: chantierId });
}

/** F-40 : signalement d'un message à l'équipe MENAO (ticket « Message signalé »). */
export async function reportMessage(messageId: string, reason: string): Promise<string | null> {
  const { error } = await supabase.rpc("report_message", {
    p_message_id: messageId,
    p_reason: reason,
  });
  return error ? messageError(error) : null;
}

/**
 * Temps réel (F-40) : nouveaux messages du chantier, seulement tant que la conversation est
 * affichée. Renvoie la fonction de désabonnement.
 */
export function subscribeToConversation(chantierId: string, onMessage: () => void): () => void {
  if (isExampleId(chantierId)) return () => {};
  const channel = supabase
    .channel(`messages:${chantierId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `chantier_id=eq.${chantierId}`,
      },
      onMessage,
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

/** Clé d'une conversation dans la mémoire des écrans. */
export const conversationScreenKey = (id: string) => `conversation:${id}`;
