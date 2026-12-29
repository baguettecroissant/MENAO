import { assistantOf, type Assistant, type SecretaryVoiceKey } from "@menao/core";
import { useEffect, useSyncExternalStore } from "react";
import { assistantKey, myTeamContext, onAssistantChange, setAssistantKey } from "./team";
import { supabase } from "./supabase";

/**
 * L'assistant de l'artisan (F-459, ADR 0623), comme sur le site : la personne choisie une fois, la
 * même à l'écrit et au téléphone. Aucun choix, ou pas encore lu : Manon.
 */
export function useAssistant(): Assistant {
  const key = useSyncExternalStore(onAssistantChange, assistantKey);
  useEffect(() => {
    // Lu avec la place dans l'entreprise, gardée quelques minutes.
    if (key === undefined) void myTeamContext().catch(() => null);
  }, [key]);
  return assistantOf(key);
}

/** Choix enregistré dans toutes les formules ; les réglages du téléphone ne bougent pas. */
export async function saveAssistant(voice: SecretaryVoiceKey): Promise<boolean> {
  const { error } = await supabase.rpc("save_assistant_voice", { p_voice: voice });
  if (error) return false;
  setAssistantKey(voice);
  return true;
}
