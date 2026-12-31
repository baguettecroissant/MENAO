import { unstable_rethrow } from "next/navigation";
import { fr } from "@/i18n/fr";
import type { FormState } from "@/lib/auth/form";

/** Réponse mise à la place de celle du serveur quand il n'a pas pu être joint. */
export type Unreached = { ok: false; error: string; fieldErrors?: undefined; lost: true };

/** Nouvel essai d'un enregistrement automatique perdu faute de réseau. */
export const RETRY_MS = 5000;

/**
 * Action du serveur appelée par un écran de saisie (F-377). Sans réseau, elle échoue au lieu de
 * répondre ; dans une transition, cette erreur remplacerait l'écran par la page d'erreur, et ce
 * qui venait d'être tapé serait perdu. Elle devient ici un refus ordinaire, que l'écran affiche.
 * Les redirections du serveur, elles, passent.
 */
export async function reachServer<T>(call: Promise<T>): Promise<T | Unreached> {
  try {
    return await call;
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: fr.errors.generic, lost: true };
  }
}

/**
 * La même garde pour une action qui répond par un `status` (espace commercial, F-491) : sans réseau,
 * elle rend une erreur ordinaire. Un conseiller travaille en tournée, souvent mal couvert.
 */
export async function reachStatus<T>(
  call: Promise<T>,
): Promise<T | { status: "error"; message: string; field?: undefined }> {
  const result = await reachServer(call);
  return result && typeof result === "object" && "lost" in result
    ? { status: "error", message: fr.errors.generic }
    : (result as T);
}

/** Champs de texte d'un envoi : rendus au formulaire quand l'envoi n'est pas passé. */
const typedValues = (data: FormData): Record<string, string> =>
  Object.fromEntries(
    [...data].flatMap(([name, value]) =>
      typeof value === "string" ? [[name, value] as const] : [],
    ),
  );

/**
 * La même garde pour un formulaire à `useActionState` (F-491) : sans réseau, l'action rend une
 * erreur et ce qui était tapé, au lieu de remplacer l'écran par la page d'erreur.
 */
export const reachAction =
  <S extends FormState>(action: (previous: S, data: FormData) => Promise<S>) =>
  async (previous: S, data: FormData): Promise<S> => {
    const result = await reachServer(action(previous, data));
    // Une action qui redirige ne rend rien : la page change.
    return result && "lost" in result
      ? ({ error: result.error, values: typedValues(data) } as S)
      : (result as S);
  };
