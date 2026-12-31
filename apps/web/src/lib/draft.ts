import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Brouillons gardés le temps de la visite (F-481, F-491) : ce qui est commencé survit à un
 * changement de page. Stockage refusé par le navigateur : le texte reste dans la page.
 */
export function readDraft(key: string): string {
  try {
    return window.sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function writeDraft(key: string, text: string): void {
  try {
    if (text) window.sessionStorage.setItem(key, text);
    else window.sessionStorage.removeItem(key);
  } catch {
    // Stockage refusé : rien à garder.
  }
}

/** Texte d'un champ, gardé sous `key`. Relu après l'affichage : le serveur ne le connaît pas. */
export function useDraft(key: string) {
  const [text, setText] = useState("");
  const latest = useRef("");
  const write = useCallback(
    (next: string | ((before: string) => string)) => {
      latest.current = typeof next === "function" ? next(latest.current) : next;
      setText(latest.current);
      writeDraft(key, latest.current);
    },
    [key],
  );
  useEffect(() => {
    const draft = readDraft(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- brouillon lu une fois dans le navigateur
    if (draft && !latest.current) write(draft);
  }, [key, write]);
  return [text, write] as const;
}
