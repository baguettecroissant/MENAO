// Coût des scripts d'évaluation (eval/*.ts, ADR 0518) : calculé sur l'usage renvoyé par chaque
// réponse de l'API Anthropic (jetons d'entrée, de sortie, écrits et lus dans le cache, recherches
// web) et sur la table de tarifs ci-dessous. Seul fichier de tarifs des évaluations : le mettre à
// jour ici quand Anthropic change ses prix. Jamais chargé par une Edge Function.
import type Anthropic from "@anthropic-ai/sdk";

/** Date du relevé des tarifs et page source (dollars US par million de jetons). */
export const PRICES_CHECKED_ON = "2026-12-29";
export const PRICES_SOURCE = "https://platform.claude.com/docs/en/about-claude/pricing";

/** Dollars par million de jetons. */
type Price = {
  input: number;
  /** Écriture dans le cache de 5 minutes (1,25 × l'entrée). */
  write5m: number;
  /** Écriture dans le cache d'une heure (2 × l'entrée). */
  write1h: number;
  /** Lecture dans le cache (et rafraîchissement). */
  read: number;
  output: number;
};

const PRICES: Record<string, Price & { overLongPrompt?: Price }> = {
  "claude-opus-5-6": { input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 },
  "claude-opus-5-5": { input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 },
  "claude-sonnet-5-6": { input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
  "claude-sonnet-5-5": { input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
  // Haiku 5.5 : prix plus élevés pour une requête de plus de 100 000 jetons d'entrée (cache compris).
  "claude-haiku-5-5": {
    input: 0.1,
    write5m: 0.125,
    write1h: 0.2,
    read: 0.01,
    output: 0.5,
    overLongPrompt: { input: 0.5, write5m: 0.625, write1h: 1, read: 0.05, output: 2.5 },
  },
};
const LONG_PROMPT_TOKENS = 100_000;
/** Recherche web côté serveur : 10 $ les 1 000 recherches. */
const WEB_SEARCH_USD = 0.01;

/**
 * Nom de tarif d'un modèle : « claude-haiku-5-5 », aussi pour « claude-haiku-5.5 »,
 * « anthropic/claude-haiku-5.5 » (anciens rapports) ou un nom daté (« …-20261101 »).
 */
export function modelKey(model: string): string {
  return model
    .replace(/^anthropic\//, "")
    .replace(/\./g, "-")
    .replace(/-\d{8}$/, "");
}

function priceOf(model: string): Price & { overLongPrompt?: Price } {
  const price = PRICES[modelKey(model)];
  if (!price) {
    throw new Error(`Tarif inconnu : ${model} (ajouter le modèle dans _shared/eval-cost.ts)`);
  }
  return price;
}

/** Usage tel que renvoyé par l'API Messages (champs facultatifs, valeurs nulles tolérées). */
export type Usage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation?: {
    ephemeral_5m_input_tokens?: number | null;
    ephemeral_1h_input_tokens?: number | null;
  } | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
};

/** Coût d'une réponse en dollars. */
export function costUsd(model: string, usage: Usage | null | undefined): number {
  if (!usage) return 0;
  const base = priceOf(model);
  const input = usage.input_tokens ?? 0;
  const read = usage.cache_read_input_tokens ?? 0;
  const written = usage.cache_creation_input_tokens ?? 0;
  // Sans détail, toute écriture est comptée au cache de 5 minutes (celui par défaut).
  const written1h = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const written5m = usage.cache_creation?.ephemeral_5m_input_tokens ?? written - written1h;
  const price =
    base.overLongPrompt && input + read + written > LONG_PROMPT_TOKENS ? base.overLongPrompt : base;
  const tokens =
    input * price.input +
    written5m * price.write5m +
    written1h * price.write1h +
    read * price.read +
    (usage.output_tokens ?? 0) * price.output;
  return tokens / 1_000_000 + (usage.server_tool_use?.web_search_requests ?? 0) * WEB_SEARCH_USD;
}

/** Dollars par jeton (entrée sans cache, sortie), pour les estimations faites avant tout appel. */
export function perToken(model: string): { prompt: number; completion: number } {
  const price = priceOf(model);
  return { prompt: price.input / 1_000_000, completion: price.output / 1_000_000 };
}

/** Dépense cumulée d'une évaluation, mesurée réponse par réponse. */
export class Spending {
  total = 0;
  calls = 0;
  private caseStart = 0;
  private worstCase = 0;

  add(model: string, usage: Usage | null | undefined): number {
    const cost = costUsd(model, usage);
    this.total += cost;
    this.calls += 1;
    return cost;
  }

  /**
   * Compte chaque réponse de `client.messages.create` (appels non diffusés en continu), y compris
   * ceux faits par le code des Edge Functions. Renvoie le même client.
   */
  track(client: Anthropic): Anthropic {
    const create = client.messages.create.bind(client.messages);
    client.messages.create = (async (
      params: Anthropic.MessageCreateParamsNonStreaming,
      options?: Anthropic.RequestOptions,
    ) => {
      const response = await create(params, options);
      this.add(response.model || params.model, response.usage);
      return response;
    }) as unknown as typeof client.messages.create;
    return client;
  }

  /**
   * À appeler avant chaque cas : vrai s'il faut s'arrêter, quand le cas suivant, compté au prix du
   * plus cher déjà passé, ferait dépasser le plafond (arrêt avant le dépassement, pas après).
   */
  stopBefore(ceilingUsd: number): boolean {
    this.worstCase = Math.max(this.worstCase, this.total - this.caseStart);
    this.caseStart = this.total;
    return this.total + this.worstCase > ceilingUsd;
  }
}

/** Ligne de rapport : coût réel et origine des tarifs. */
export function costLine(spending: Spending): string {
  return `Coût réel (usage des réponses, tarifs Anthropic du ${PRICES_CHECKED_ON}) : ${spending.total.toFixed(4)} $ pour ${spending.calls} appel(s).`;
}
