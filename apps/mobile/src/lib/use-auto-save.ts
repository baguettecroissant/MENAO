import { useCallback, useEffect, useRef, useState } from "react";
import { fr } from "@/i18n/fr";

/**
 * Enregistrement automatique (lot 116, décision 8) : pas de bouton « Enregistrer ». Un choix
 * (bouton, interrupteur) s'enregistre aussitôt ; un champ texte après une courte pause ou à la
 * sortie du champ. Les enregistrements passent un par un, dans l'ordre des changements, même
 * d'un écran à l'autre ; ceux en attente partent quand on quitte l'écran.
 */
export type SaveResult = { ok: true } | { ok: false; error: string };
export type SaveStatus = "idle" | "saving" | "saved" | "error";
type Save = () => Promise<SaveResult>;

/** Pause après la dernière frappe avant d'enregistrer un champ texte. */
export const AUTO_SAVE_DELAY_MS = 800;

let queue: Promise<unknown> = Promise.resolve();

/** File unique : un enregistrement ne commence qu'à la fin du précédent. */
function enqueue(save: Save): Promise<SaveResult> {
  const next = queue
    .then(save, save)
    .catch((): SaveResult => ({ ok: false, error: fr.proQuoteSettings.saveError }));
  queue = next;
  return next;
}

export function useAutoSave(onSaved?: () => void) {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pending = useRef(new Map<string, Save>());
  const failures = useRef(new Map<string, string>());
  const running = useRef(0);
  const mounted = useRef(true);
  const saved = useRef(onSaved);
  useEffect(() => {
    saved.current = onSaved;
  }, [onSaved]);

  const run = useCallback((key: string, save: Save) => {
    clearTimeout(timers.current.get(key));
    timers.current.delete(key);
    pending.current.delete(key);
    running.current += 1;
    setStatus("saving");
    void enqueue(save).then((result) => {
      running.current -= 1;
      if (result.ok) {
        failures.current.delete(key);
        saved.current?.();
      } else {
        failures.current.set(key, result.error);
      }
      if (!mounted.current) return;
      setErrors(Object.fromEntries(failures.current));
      setStatus(running.current > 0 ? "saving" : failures.current.size > 0 ? "error" : "saved");
    });
  }, []);

  /** Enregistrement après la pause (champ texte) ; une nouvelle frappe repousse l'envoi. */
  const later = useCallback(
    (key: string, save: Save) => {
      clearTimeout(timers.current.get(key));
      pending.current.set(key, save);
      timers.current.set(
        key,
        setTimeout(() => run(key, save), AUTO_SAVE_DELAY_MS),
      );
    },
    [run],
  );

  /** Sortie du champ : ce qui attend part tout de suite. */
  const flush = useCallback(
    (key: string) => {
      const save = pending.current.get(key);
      if (save) run(key, save);
    },
    [run],
  );

  // Écran quitté : les champs encore en attente sont enregistrés quand même.
  useEffect(() => {
    mounted.current = true;
    const waiting = pending.current;
    const clocks = timers.current;
    return () => {
      mounted.current = false;
      for (const [key, save] of waiting) {
        clearTimeout(clocks.get(key));
        void enqueue(save).then((result) => {
          if (result.ok) saved.current?.();
        });
      }
      waiting.clear();
      clocks.clear();
    };
  }, []);

  return { status, errors, run, later, flush } as const;
}
