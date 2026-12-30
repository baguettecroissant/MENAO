import {
  parseSiteInstructions,
  parseTeamDays,
  parseWeatherDays,
  type SiteInstruction,
  type TeamDay,
  type WeatherDay,
} from "@menao/core";
import type { AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";

/** Journée de l'équipe, consignes et météo des chantiers (F-487, ADR 0648). */
export const teamDaysKey = [...PRO_KEY, "equipe", "journees"] as const;
export const siteInstructionsKey = (chantierId: string) =>
  [...PRO_KEY, "equipe", "consignes", chantierId] as const;
export const weatherKey = [...PRO_KEY, "meteo"] as const;

/** Fonction pas encore dans la base : rien à montrer. Toute autre panne garde ce qui est à l'écran. */
const read = ({
  data,
  error,
}: {
  data: unknown;
  error: { code?: string; message: string } | null;
}) => {
  if (error && error.code !== "PGRST202") throw new Error(error.message);
  return error ? null : data;
};

/** Aujourd'hui et demain ; `null` : base pas encore à jour. */
export async function fetchTeamDays(supabase: AgendaClient): Promise<TeamDay[] | null> {
  return parseTeamDays(read(await supabase.rpc("my_team_days", { p_days: 2 })));
}

export async function fetchSiteInstructions(
  supabase: AgendaClient,
  chantierId: string,
): Promise<SiteInstruction[]> {
  return parseSiteInstructions(
    read(await supabase.rpc("chantier_instructions", { p_chantier_id: chantierId })),
  );
}

/** Neuf jours de prévisions autour de l'entreprise. */
export async function fetchWeather(supabase: AgendaClient): Promise<WeatherDay[]> {
  return parseWeatherDays(read(await supabase.rpc("my_weather")));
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
