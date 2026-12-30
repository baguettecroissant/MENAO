import {
  parseSiteInstructions,
  parseTeamDays,
  parseWeatherDays,
  type SiteInstruction,
  type TeamDay,
  type WeatherDay,
} from "@menao/core";
import { examplesActive } from "./examples";
import { screenGeneration } from "./screen-cache";
import { supabase } from "./supabase";
import { useFocusData } from "./use-focus-data";

/**
 * Journée de l'équipe, consignes et météo des chantiers (F-487, ADR 0648), comme sur le site.
 * `null` : espace d'exemples, base pas encore à jour, ou lecture impossible.
 */
async function loadTeamDays(): Promise<TeamDay[] | null> {
  if (examplesActive()) return null;
  const { data, error } = await supabase.rpc("my_team_days", { p_days: 2 });
  return error ? null : parseTeamDays(data);
}

/** Aujourd'hui et demain, gardés sur le téléphone : l'ouvrier les relit sans réseau. */
export const useTeamDays = () => useFocusData(loadTeamDays, undefined, "tab:equipe");

export const siteInstructionsKey = (chantierId: string) => `consignes:${chantierId}`;
export async function loadSiteInstructions(chantierId: string): Promise<SiteInstruction[] | null> {
  if (examplesActive()) return null;
  const { data, error } = await supabase.rpc("chantier_instructions", {
    p_chantier_id: chantierId,
  });
  return error ? null : parseSiteInstructions(data);
}

/** Les prévisions changent peu : gardées une heure. */
const WEATHER_MS = 3_600_000;
let forecast: { at: number; generation: number; days: WeatherDay[] } | null = null;
async function loadWeather(): Promise<WeatherDay[] | null> {
  if (examplesActive()) return null;
  // Autre compte : ses chantiers sont ailleurs.
  const generation = screenGeneration();
  if (forecast?.generation === generation && Date.now() - forecast.at < WEATHER_MS) {
    return forecast.days;
  }
  const { data, error } = await supabase.rpc("my_weather");
  if (error) return null;
  const days = parseWeatherDays(data);
  forecast = { at: Date.now(), generation, days };
  return days;
}

/** Prévisions autour de l'artisan. */
export const useWeather = () => useFocusData(loadWeather, undefined, "meteo")[0];

/** Nos refus sont en français ; tout autre message technique reste tu. */
const refusal = (error: { code?: string; message?: string }) =>
  error.code === "22023" || error.code === "42501" ? (error.message ?? "") : "";

/** `null` : c'est fait. */
export async function giveInstruction(input: {
  userId: string;
  text: string;
  dueOn: string;
  chantierId: string | null;
}): Promise<string | null> {
  const { error } = await supabase.rpc("save_team_instruction", {
    p_user_id: input.userId,
    p_body: input.text,
    p_due_on: input.dueOn,
    ...(input.chantierId ? { p_chantier_id: input.chantierId } : {}),
  });
  return error && refusal(error);
}

export async function checkInstruction(id: string, done: boolean, note?: string): Promise<boolean> {
  const { error } = await supabase.rpc("set_instruction_done", {
    p_id: id,
    p_done: done,
    ...(note ? { p_note: note } : {}),
  });
  return !error;
}

export async function removeInstruction(id: string): Promise<boolean> {
  const { error } = await supabase.rpc("delete_team_instruction", { p_id: id });
  return !error;
}
