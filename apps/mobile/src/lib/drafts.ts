import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { kv } from "./kv";
import { secureStorage } from "./secure-storage";
import { supabase } from "./supabase";

/**
 * Brouillons gardés sur le téléphone (F-491) : un message commencé survit à un changement d'écran
 * ou à la fermeture de l'appli. Rangés par compte, dans le trousseau : un autre compte sur le même
 * téléphone ne les voit pas.
 */
const SAVE_DELAY_MS = 400;

async function storageKey(name: string): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  return id ? `menao.brouillon.${id}.${name}` : null;
}

async function readDraft(name: string): Promise<string> {
  const key = await storageKey(name);
  if (!key) return "";
  const store = Platform.OS === "web" ? kv.get(key) : secureStorage.getItem(key);
  return (await store.catch(() => null)) ?? "";
}

// L'un après l'autre : deux enregistrements en même temps mélangeraient leurs morceaux.
let saving: Promise<void> = Promise.resolve();

function saveDraft(name: string, text: string): Promise<void> {
  saving = saving
    .then(async () => {
      const key = await storageKey(name);
      if (!key) return;
      if (Platform.OS === "web") await (text ? kv.set(key, text) : kv.remove(key));
      else await (text ? secureStorage.setItem(key, text) : secureStorage.removeItem(key));
    })
    // Sans stockage, le texte reste à l'écran.
    .catch(() => undefined);
  return saving;
}

/** Texte d'un champ, gardé sous `name`, même écrit après la fermeture de l'écran (envoi raté). */
export function useDraft(name: string) {
  const [text, setText] = useState("");
  const latest = useRef("");
  const touched = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const write = useCallback(
    (next: string | ((before: string) => string)) => {
      touched.current = true;
      latest.current = typeof next === "function" ? next(latest.current) : next;
      setText(latest.current);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        void saveDraft(name, latest.current);
      }, SAVE_DELAY_MS);
    },
    [name],
  );

  useEffect(() => {
    let live = true;
    void saving
      .then(() => readDraft(name))
      .then((draft) => {
        if (!live || touched.current || !draft) return;
        latest.current = draft;
        setText(draft);
      });
    return () => {
      live = false;
      if (!timer.current) return;
      clearTimeout(timer.current);
      timer.current = null;
      void saveDraft(name, latest.current);
    };
  }, [name]);

  return [text, write] as const;
}
