import { useEffect, type ReactNode } from "react";
import { AppState } from "react-native";
import { emitLiveChange, onLiveChange } from "./live-signal";
import { expirePreloads } from "./screen-cache";
import { useSession } from "./session";
import { supabase } from "./supabase";

/**
 * Tables suivies en direct (F-263) : chaque étape d'un chantier est journalisée dans
 * `chantier_events` (règle 6) et presque chaque action prévient quelqu'un (`notifications`). Les
 * règles d'accès (RLS) filtrent ce que chacun reçoit.
 */
const LIVE_TABLES = [
  "chantier_events",
  "notifications",
  "requests",
  "appointments",
  "chantier_work_slots",
  "messages",
  "invoices",
  "reviews",
] as const;

/**
 * Écrans à jour sans tirer pour actualiser (F-263, lot 2 du test de A à Z) : un changement poussé
 * par la base, ou le retour de l'application au premier plan, fait relire l'écran affiché et les
 * pastilles. Rien sans compte connecté.
 */
export function LiveProvider({ children }: { children: ReactNode }) {
  const { session, signedIn, space } = useSession();
  const userId = signedIn ? (session?.user.id ?? null) : null;

  // Données chargées d'avance périmées dès qu'un changement arrive (F-263).
  useEffect(() => onLiveChange(expirePreloads), []);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase.channel(`live:${userId}`);
    for (const table of LIVE_TABLES) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, emitLiveChange);
    }
    channel.subscribe();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") emitLiveChange();
    });
    return () => {
      subscription.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  // Consigne donnée ou cochée (F-487), appel de l'assistante (F-510) : chacun sur un canal à part,
  // comme sur le site. Une base qui n'a pas encore la table ne coupe pas le reste du direct.
  const artisanUserId = space === "artisan" ? userId : null;
  useEffect(() => {
    if (!artisanUserId) return;
    const channels = (
      [
        ["live-equipe", "team_instructions"],
        ["live-appel", "assistant_calls"],
      ] as const
    ).map(([name, table]) =>
      supabase
        .channel(`${name}:${artisanUserId}`)
        .on("postgres_changes", { event: "*", schema: "public", table }, emitLiveChange)
        .subscribe(),
    );
    return () => {
      for (const channel of channels) void supabase.removeChannel(channel);
    };
  }, [artisanUserId]);

  return children;
}
