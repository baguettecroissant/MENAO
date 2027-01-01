"use client";

import type { GuideStepKey, HelpChannel } from "@menao/core";
import { helpStateSchema, type HelpState } from "@menao/validation";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/client";

/**
 * « Besoin d'aide ? » (F-338, ADR 0521) : tout se décide en base (créneaux libres, une seule demande
 * ouverte, alertes) ; le navigateur affiche l'état qu'elle renvoie.
 */
export type HelpResult = { state: HelpState } | { error: string };

function read(data: unknown): HelpState | null {
  const parsed = helpStateSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function loadHelp(): Promise<HelpState | null> {
  const { data, error } = await createClient().rpc("my_help");
  return error ? null : read(data);
}

export async function sendHelp(request: {
  channel: HelpChannel;
  step: GuideStepKey | null;
  phone: string | null;
  at: string | null;
}): Promise<HelpResult> {
  const { data, error } = await createClient().rpc("request_help", {
    p_channel: request.channel,
    // « Les formules » (F-503) : pour l'équipe, une question sur la formule (étapes de la base).
    ...(request.step ? { p_step: request.step === "tarifs" ? "formule" : request.step } : {}),
    ...(request.phone ? { p_phone: request.phone } : {}),
    ...(request.at ? { p_at: request.at } : {}),
  });
  // 22023 : message écrit pour l'artisan (heure déjà prise, visio indisponible…).
  if (error) {
    return { error: error.code === "22023" ? error.message : fr.pro.signupHelp.failed };
  }
  const state = read(data);
  return state ? { state } : { error: fr.pro.signupHelp.failed };
}

export async function dropHelp(): Promise<HelpResult> {
  const { data, error } = await createClient().rpc("cancel_help");
  const state = error ? null : read(data);
  return state ? { state } : { error: fr.errors.generic };
}
