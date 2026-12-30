import {
  parseSiteInstructions,
  parseTeamDays,
  parseWeatherDays,
  parseWeatherThreats,
  type SiteInstruction,
  type TeamDay,
  type WeatherDay,
  type WeatherThreat,
} from "@menao/core";
import type { AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";

/** Journée de l'équipe, consignes et météo des chantiers (F-487, ADR 0648). */
export const teamDaysKey = [...PRO_KEY, "equipe", "journees"] as const;
export const siteInstructionsKey = (chantierId: string) =>
  [...PRO_KEY, "equipe", "consignes", chantierId] as const;
export const weatherKey = [...PRO_KEY, "meteo"] as const;

/** Aujourd'hui et demain ; `null` : base pas encore à jour. */
export async function fetchTeamDays(supabase: AgendaClient): Promise<TeamDay[] | null> {
  const { data } = await supabase.rpc("my_team_days", { p_days: 2 });
  return parseTeamDays(data);
}

export async function fetchSiteInstructions(
  supabase: AgendaClient,
  chantierId: string,
): Promise<SiteInstruction[]> {
  const { data } = await supabase.rpc("chantier_instructions", { p_chantier_id: chantierId });
  return parseSiteInstructions(data);
}

export type Weather = { days: WeatherDay[]; threats: WeatherThreat[] };
export async function fetchWeather(supabase: AgendaClient): Promise<Weather> {
  const [days, threats] = await Promise.all([
    supabase.rpc("my_weather"),
    supabase.rpc("my_weather_threats"),
  ]);
  return { days: parseWeatherDays(days.data), threats: parseWeatherThreats(threats.data) };
}

/** Nos refus sont en français ; tout autre message technique reste tu. */
const refusal = (error: { code?: string; message?: string }) =>
  error.code === "22023" || error.code === "42501" ? (error.message ?? "") : "";

/** `null` : c'est fait. */
export async function giveInstruction(
  supabase: AgendaClient,
  input: { userId: string; text: string; dueOn: string; chantierId: string | null },
): Promise<string | null> {
  const { error } = await supabase.rpc("save_team_instruction", {
    p_user_id: input.userId,
    p_body: input.text,
    p_due_on: input.dueOn,
    ...(input.chantierId ? { p_chantier_id: input.chantierId } : {}),
  });
  return error && refusal(error);
}

export async function checkInstruction(
  supabase: AgendaClient,
  id: string,
  done: boolean,
  note?: string,
): Promise<boolean> {
  const { error } = await supabase.rpc("set_instruction_done", {
    p_id: id,
    p_done: done,
    ...(note ? { p_note: note } : {}),
  });
  return !error;
}

export async function removeInstruction(supabase: AgendaClient, id: string): Promise<boolean> {
  const { error } = await supabase.rpc("delete_team_instruction", { p_id: id });
  return !error;
}
