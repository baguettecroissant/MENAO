"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fr } from "@/i18n/fr";
import { isSigningOut } from "@/lib/auth/signing-out";
import { createClient } from "@/lib/supabase/client";

const t = fr.admin.overview;
/** Tables suivies en direct (publication supabase_realtime, ADR 0045). */
const TABLES = ["projects", "requests", "chantier_events", "tickets", "artisans"] as const;
export type LiveTable = (typeof TABLES)[number];
/** Plusieurs changements rapprochés ne déclenchent qu'une actualisation. */
const DEBOUNCE_MS = 2_000;
/** Actualisation de secours, si le temps réel est indisponible ou coupé. */
const POLL_MS = 60_000;
const clock = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "Europe/Paris",
});

/** Relit la page à chaque changement des tables suivies, ou chaque minute ; dit si le direct est branché. */
export function usePageLive({
  channel: channelName = "admin:vue-ensemble",
  tables = TABLES,
  debounceMs = DEBOUNCE_MS,
}: { channel?: string; tables?: readonly LiveTable[]; debounceMs?: number } = {}): boolean {
  const router = useRouter();
  const [live, setLive] = useState(false);
  // Tables comparées par leur liste : un nouveau tableau à chaque actualisation ne réabonne pas.
  const tableKey = tables.join(",");

  useEffect(() => {
    const supabase = createClient();
    let pending: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (pending) return;
      pending = setTimeout(() => {
        pending = null;
        if (!isSigningOut()) router.refresh();
      }, debounceMs);
    };
    const channel = supabase.channel(channelName);
    for (const table of tableKey.split(",")) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    }
    channel.subscribe((status) => setLive(status === "SUBSCRIBED"));
    const poll = setInterval(() => {
      if (document.visibilityState === "visible" && !isSigningOut()) router.refresh();
    }, POLL_MS);
    return () => {
      clearInterval(poll);
      if (pending) clearTimeout(pending);
      void supabase.removeChannel(channel);
    };
  }, [router, channelName, tableKey, debounceMs]);
  return live;
}

/**
 * Vue d'ensemble en direct (F-58, ADR 0045) : chaque changement sur les tables suivies relance le
 * rendu de la page ; sans temps réel, la page s'actualise chaque minute tant qu'elle est visible.
 * Aussi pour les chiffres du lancement (F-66, lot 2, ADR 0209), sur leur propre canal, une
 * partie des tables seulement et un regroupement plus long, leur calcul étant lourd (`channel`,
 * `tables`, `debounceMs`). Rien n'est relancé pendant une déconnexion (F-326).
 */
export function LiveRefresh({
  renderedAt,
  channel,
  tables,
  debounceMs,
  onImage = false,
}: {
  renderedAt: string;
  channel?: string;
  tables?: readonly LiveTable[];
  debounceMs?: number;
  /** Posé sur la couverture de la Vue d'ensemble : en blanc. */
  onImage?: boolean;
}) {
  const live = usePageLive({ channel, tables, debounceMs });
  return (
    <p
      role="status"
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-sm sm:shrink-0 sm:flex-nowrap sm:whitespace-nowrap ${
        onImage ? "text-white/90" : "text-muted-foreground"
      }`}
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${
          live
            ? `animate-pulse motion-reduce:animate-none ${onImage ? "bg-[#6fe3b1]" : "bg-success"}`
            : onImage
              ? "bg-white/70"
              : "bg-border-strong"
        }`}
      />
      <span className={`font-medium ${onImage ? "text-white" : "text-foreground"}`}>
        {live ? t.live : t.auto}
      </span>
      <span>· {t.updatedAt(clock.format(new Date(renderedAt)))}</span>
    </p>
  );
}
