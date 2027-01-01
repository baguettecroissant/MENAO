import type { SecretaryVoiceKey } from "@menao/core";
import { requireOptionalNativeModule } from "expo";
import { useSyncExternalStore } from "react";

/**
 * Parler à son assistante sans ouvrir MENAO (F-510, ADR 0669) : widget, bouton de l'écran verrouillé
 * et Siri sur iPhone, bouton du volet du haut sur Android. Tous ouvrent l'application, qui écoute.
 */
type Portrait = "manon" | "marie" | "julien" | "baptiste";
type Shortcuts = {
  /** Ce qu'ils montrent ; sans prénom : compte déconnecté, ou sans assistante. */
  partager(name: string | null, portrait: Portrait | null, ready: number): void;
  /** Bouton ou Siri viennent d'ouvrir l'application : vrai une seule fois par demande. */
  demande(): boolean;
  /** Android 13 et suivants : l'application peut proposer elle-même son bouton. */
  tuile: boolean;
  ajouterTuile(): Promise<"posee" | "deja" | "non">;
  addListener(event: "ouvrir", listener: () => void): { remove(): void };
};

/** `null` : Expo Go, navigateur. */
export const shortcuts = requireOptionalNativeModule<Shortcuts>("Raccourcis");

export const SHORTCUT_PORTRAIT: Record<SecretaryVoiceKey, Portrait> = {
  lucie: "marie",
  claire: "manon",
  marcel: "julien",
  alexandre: "baptiste",
};

/** Un départ à froid peut prendre du temps ; passé ce délai, l'écouter surprendrait. */
export const TALK_FRESH_MS = 60_000;

let asked: number | null = null;
const listeners = new Set<() => void>();
function set(at: number | null) {
  asked = at;
  for (const listener of [...listeners]) listener();
}

/** Il veut lui parler : gardé jusqu'à ce que son compte soit prêt. */
export const askToTalk = () => set(Date.now());
export const forgetTalk = () => set(null);
/** L'heure de la demande en attente. */
export const useTalkAsked = (): number | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => asked,
    () => asked,
  );

/** Le lien du widget et du bouton Android. */
export const isTalkLink = (link: string): boolean =>
  /(^|\/)pro-assistante\/?\?([^#]*&)?parler=1(&|#|$)/.test(link);
