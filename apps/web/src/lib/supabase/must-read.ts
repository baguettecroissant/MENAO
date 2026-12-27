import "server-only";
import { isPassingReadFailure } from "@menao/core";

type Outcome = {
  data: unknown;
  error: { code?: string; message: string } | null;
  status: number;
};

/**
 * Attentes avant chaque nouvel essai. Un visiteur n'attend pas ; la construction du site, si : elle
 * lit des centaines de pages d'un coup, et une base occupée quelques secondes ne doit pas
 * l'interrompre (F-419, ADR 0587).
 */
const RETRIES_MS =
  process.env.NEXT_PHASE === "phase-production-build" ? [500, 2000, 5000, 10_000] : [300];

/**
 * Lecture dont dépend toute la page (F-406, ADR 0575). Une panne passagère n'est jamais prise pour
 * une donnée absente : la lecture est refaite, puis l'erreur remonte (page « Réessayer » et
 * Sentry). Un refus ou une ligne absente rendent `null`, comme avant. Lectures seulement.
 */
export async function mustRead<R extends Outcome>(read: () => PromiseLike<R>): Promise<R["data"]> {
  let outcome = await read();
  for (const wait of RETRIES_MS) {
    if (!isPassingReadFailure(outcome)) break;
    await new Promise((resolve) => setTimeout(resolve, wait));
    outcome = await read();
  }
  if (isPassingReadFailure(outcome)) {
    // Le code et le statut seulement : le message de la base peut citer des données (règle 11).
    throw new Error(`Lecture impossible (${outcome.status} ${outcome.error?.code ?? ""})`.trim());
  }
  return outcome.data;
}
