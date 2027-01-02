import "server-only";
import { redirect } from "next/navigation";
import type { AnyRoute } from "@/lib/route";
import { getOnboardingContext } from "./context";
import { SETTINGS_PATHS, inCompanySettings, type SettingsStep } from "./settings-paths";

type SearchParams = Record<string, string | string[] | undefined>;

function query(params: SearchParams | undefined) {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params ?? {})) {
    for (const one of Array.isArray(value) ? value : value === undefined ? [] : [value]) {
      search.append(name, one);
    }
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/**
 * Étape de l'inscription ouverte par un artisan validé (ancien lien, retour de Stripe…) : renvoi
 * vers sa page dans « Mon entreprise » (F-332, ADR 0515), paramètres gardés (`?type=`, `?retour=`).
 * L'ancre (`#…`) suit d'elle-même la redirection. Sans effet pendant l'inscription.
 */
export async function redirectToSettings(
  step: SettingsStep,
  params?: SearchParams,
  suffix = "",
): Promise<void> {
  const { artisan } = await getOnboardingContext();
  if (!inCompanySettings(artisan.status)) return;
  redirect(`${SETTINGS_PATHS[step]}${suffix}${query(params)}` as AnyRoute);
}
