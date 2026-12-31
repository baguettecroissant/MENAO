/**
 * Envoi de plusieurs fichiers (F-22, F-268, F-491), sur le site et dans l'appli : ce qui n'est pas
 * passé reste sous la main pour réessayer, sans rouvrir la photothèque.
 */

/** Liste découpée en lots de `size` au plus, dans l'ordre. */
export function inBatches<T>(items: readonly T[], size: number): T[][] {
  if (size < 1) return items.length > 0 ? [[...items]] : [];
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );
}

/** Refus définitifs : renvoyer le même fichier donnerait la même réponse. */
const FINAL = new Set([
  "unreadable",
  "invalid",
  "invalid_type",
  "too_large",
  "not_found",
  "locked",
  "limit",
]);
export const canRetryUpload = (status: string): boolean => !FINAL.has(status);

export type UploadResult<T, S extends string = string> = {
  added: number;
  /** À renvoyer d'un toucher (réseau, trop d'envois), dans l'ordre d'origine. */
  left: T[];
  /** Fichiers refusés pour de bon : illisibles, mauvais format… */
  refused: number;
  /** Plafond atteint, conversation fermée ou trop d'envois : les suivants ne sont pas partis. */
  stopped: S | null;
  /** Dernière réponse qui n'est pas « ok ». */
  last: S | null;
};

/** Après ces réponses, les fichiers suivants auraient la même. */
const STOPS = new Set(["limit", "locked", "rate_limited"]);

/**
 * Envoie les fichiers, `concurrency` à la fois (un par un : dans l'ordre). `onProgress` : rang du
 * dernier fichier parti. Un envoi qui casse compte comme une coupure, jamais comme un arrêt.
 */
export async function uploadBatch<T, S extends string>(
  items: readonly T[],
  upload: (item: T) => Promise<S>,
  onProgress?: (done: number, total: number) => void,
  concurrency = 1,
): Promise<UploadResult<T, S>> {
  const statuses: (S | "unavailable" | null)[] = items.map(() => null);
  let stopped: S | null = null;
  let last: S | null = null;
  let next = 0;
  async function worker() {
    while (stopped === null && next < items.length) {
      const index = next++;
      onProgress?.(index + 1, items.length);
      let status: S | "unavailable";
      try {
        status = await upload(items[index] as T);
      } catch {
        status = "unavailable";
      }
      statuses[index] = status;
      if (status === "ok") continue;
      last = status as S;
      if (STOPS.has(status)) stopped = status as S;
    }
  }
  const workers = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: workers }, worker));
  // Arrêt définitif (plafond, conversation fermée) : les fichiers suivants n'ont plus lieu d'être.
  const over = stopped !== null && !canRetryUpload(stopped);
  return {
    added: statuses.filter((s) => s === "ok").length,
    left: over
      ? []
      : items.filter((_, i) => {
          const status = statuses[i];
          return status == null || (status !== "ok" && canRetryUpload(status));
        }),
    refused: statuses.filter((s) => s && s !== "ok" && s !== stopped && !canRetryUpload(s)).length,
    stopped,
    last,
  };
}
