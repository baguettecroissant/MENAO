import "server-only";

const BUILDING = process.env.NEXT_PHASE === "phase-production-build";

/**
 * Pendant la construction du site, une même lecture n'est faite qu'une fois par processus : les
 * pages préparées ensemble attendent la même réponse (F-419, ADR 0587). En ligne, rien ne change :
 * une promesse n'appartient qu'à la requête qui l'a lancée (Cloudflare Workers).
 */
export function onceWhileBuilding<A extends (string | number)[], R>(
  read: (...args: A) => Promise<R>,
): (...args: A) => Promise<R> {
  const started = new Map<string, Promise<R>>();
  return (...args) => {
    if (!BUILDING) return read(...args);
    const key = args.join("|");
    const known = started.get(key);
    if (known) return known;
    const reading = read(...args);
    started.set(key, reading);
    // Une lecture ratée ne reste pas : la page suivante réessaie.
    reading.catch(() => started.delete(key));
    return reading;
  };
}
