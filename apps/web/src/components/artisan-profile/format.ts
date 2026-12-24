import { tradeTitle } from "@menao/core";
import type { ArtisanProfile } from "@menao/validation";

const dayFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
/** Date AAAA-MM-JJ → « 20 février 2026 ». */
export const formatProfileDay = (iso: string) => dayFormat.format(new Date(`${iso}T00:00:00Z`));

/** Métier recherché s'il est exercé, sinon le métier principal de l'artisan (en tête de la liste). */
const shownTrade = (profile: ArtisanProfile, tradeCode?: string | null) =>
  profile.trades.find((tr) => tr.code === tradeCode) ?? profile.trades[0];

/** Code du métier affiché : il donne la couleur du mur. */
export const profileTradeCode = (profile: ArtisanProfile, tradeCode?: string | null) =>
  shownTrade(profile, tradeCode)?.code ?? null;

/** Métier affiché, au féminin si l'artisan l'a choisi (F-270). */
export function profileTrade(profile: ArtisanProfile, tradeCode?: string | null): string {
  const trade = shownTrade(profile, tradeCode);
  return trade ? tradeTitle(trade, profile.feminine) : "";
}

/** Intitulés de tous les métiers de l'artisan, au féminin s'il l'a choisi (F-270). */
export function profileTrades(profile: ArtisanProfile): string[] {
  return profile.trades.map((tr) => tradeTitle(tr, profile.feminine));
}
