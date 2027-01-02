"use server";

import { departementOfInsee } from "@menao/core";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { createPublicClient } from "@/lib/supabase/public";

const schema = z.object({
  email: z.email().max(254),
  citycode: z.string().regex(/^[0-9AB]{5}$/),
  commune: z.string().trim().min(1).max(100),
});

/**
 * « Me prévenir » hors des départements ouverts (F-515) : un seul e-mail, à l'ouverture. Le bouton
 * et sa mention valent accord pour cet e-mail, comme l'annonce du lancement (F-283).
 * TODO(legal) : même recueil du consentement que `subscribeLaunchAlert`, à valider avec l'avocate.
 */
export async function subscribeAreaAlert(input: {
  email: string;
  citycode: string;
  commune: string;
}): Promise<{ done?: boolean; error?: string }> {
  const parsed = schema.safeParse({ ...input, email: input.email.trim() });
  const departement = parsed.success ? departementOfInsee(parsed.data.citycode) : null;
  if (!parsed.success || !departement) return { error: fr.launch.notifyInvalid };
  const { error } = await createPublicClient().rpc("subscribe_area_alert", {
    p_email: parsed.data.email,
    p_departement: departement,
    p_commune: parsed.data.commune,
  });
  return error ? { error: fr.launch.notifyFailed } : { done: true };
}
