import { useCallback, useEffect, useState } from "react";
import { Alert, Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { fr } from "@/i18n/fr";
import { siteLinks } from "./env";
import { kv } from "./kv";

/**
 * Accord avant tout envoi à l'IA (F-467, ADR 0630) : règle 5.1.2 d'Apple. Demandé une fois, au
 * premier usage, avec le nom des prestataires ; repris à tout moment dans « Mon compte ». Un refus
 * n'est pas gardé : la question revient quand la personne touche de nouveau une fonction d'IA.
 */
const KEY = "menao.ia.accord";
let asking: Promise<boolean> | null = null;

/** Accord déjà donné, sans rien demander (suggestions pendant la saisie). */
export async function aiAllowed(): Promise<boolean> {
  // Version web de développement : `Alert` n'y existe pas.
  return Platform.OS === "web" || (await kv.get(KEY)) === "oui";
}

export async function setAiAllowed(allowed: boolean): Promise<void> {
  await (allowed ? kv.set(KEY, "oui") : kv.remove(KEY));
}

function question(): Promise<boolean> {
  const t = fr.aiConsent;
  return new Promise((resolve) => {
    const show = () =>
      Alert.alert(
        t.title,
        t.text,
        [
          { text: t.refuse, style: "cancel", onPress: () => resolve(false) },
          {
            text: t.more,
            // La politique lue, la question revient.
            onPress: () => void WebBrowser.openBrowserAsync(siteLinks.privacy).then(show, show),
          },
          { text: t.allow, onPress: () => void setAiAllowed(true).then(() => resolve(true)) },
        ],
        { cancelable: false },
      );
    show();
  });
}

/** Avant un envoi à l'IA : vrai si l'accord est donné, demandé s'il manque. */
export async function allowAi(): Promise<boolean> {
  if (await aiAllowed()) return true;
  asking ??= question().finally(() => {
    asking = null;
  });
  return asking;
}

/** Interrupteur de « Mon compte » : l'accord et de quoi le changer. */
export function useAiConsent(): [boolean, (allowed: boolean) => void] {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    void aiAllowed().then(setAllowed);
  }, []);
  const change = useCallback((next: boolean) => {
    if (next) return void allowAi().then(setAllowed);
    setAllowed(false);
    void setAiAllowed(false);
  }, []);
  return [allowed, change];
}
