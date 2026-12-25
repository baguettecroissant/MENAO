import { usePreventRemove } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Platform } from "react-native";
import { fr } from "@/i18n/fr";

const t = fr.proQuote;

/** Enregistrement automatique après une seconde sans modification (lot 111). */
const AUTOSAVE_MS = 1000;

/** Appelé quand l'écran se ferme, et quand l'application passe derrière (un appel arrive…). */
export function useOnLeave(callback: () => void) {
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  });
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") latest.current();
    });
    return () => {
      subscription.remove();
      latest.current();
    };
  }, []);
}

/**
 * Éditeur qui s'enregistre tout seul (devis et avenant, F-377) : une seconde après la dernière
 * modification, un envoi à la fois, et avant de quitter l'écran ou l'application. L'écran ne se
 * ferme qu'une fois l'envoi fait ; s'il échoue, ou si l'on insiste pendant qu'il part, « Quitter
 * sans enregistrer ? » le demande. La version web de l'application ne retient pas l'écran : ce qui
 * attend part à la fermeture.
 */
export function useEditorSave({
  content,
  save,
  ready = true,
  paused = false,
  leaveText,
  onBack,
}: {
  /** Tout ce que l'écran enregistre, en texte : comparé au dernier envoi réussi. */
  content: string;
  /** Envoie le contenu affiché ; faux s'il a échoué (l'écran montre pourquoi). */
  save: () => Promise<boolean>;
  /** Faux tant qu'il n'y a rien à garder (devis sans ligne, jamais enregistré). */
  ready?: boolean;
  /** Rien ne part tout seul pour l'instant : une autre action s'en charge, ou c'est un exemple. */
  paused?: boolean;
  leaveText: string;
  /** Le retour referme d'abord quelque chose dans l'écran (« Ranger »). */
  onBack?: () => void;
}) {
  const [saved, setSaved] = useState(content);
  const [failed, setFailed] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const dirty = content !== saved;

  const latest = useRef({ content, save });
  useEffect(() => {
    latest.current = { content, save };
  });
  const stored = useRef(content);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const abandoned = useRef(false);

  /** Envoie ce qui n'est pas encore en base ; `force` : même sans modification. */
  const persist = useCallback((force = false): Promise<boolean> => {
    queue.current = queue.current.then(async () => {
      const { content: sent, save: send } = latest.current;
      if (abandoned.current || (!force && sent === stored.current)) return true;
      setSaving(true);
      const ok = await send().catch(() => false);
      setSaving(false);
      if (ok) {
        stored.current = sent;
        setSaved(sent);
      }
      setFailed(ok ? null : sent);
      return ok;
    });
    return queue.current;
  }, []);

  /** Brouillon supprimé : plus rien ne part, l'écran se quitte sans question. */
  const abandon = useCallback(() => {
    abandoned.current = true;
    setLeaving(true);
  }, []);

  // Un envoi refusé ne repart pas tout seul : à la modification suivante, ou en quittant.
  const waiting = dirty && ready && !paused && !saving && failed !== content;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => void persist(), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [waiting, content, persist]);

  const trying = useRef(false);
  const held = dirty && !leaving && !paused;
  usePreventRemove(Platform.OS !== "web" && (Boolean(onBack) || held), ({ repeat }) => {
    if (onBack) return onBack();
    if (abandoned.current) return repeat();
    const ask = () =>
      Alert.alert(t.leaveTitle, leaveText, [
        { text: t.stay, style: "cancel" },
        {
          text: t.leave,
          style: "destructive",
          onPress: () => {
            setLeaving(true);
            repeat();
          },
        },
      ]);
    if (!ready || trying.current) {
      trying.current = false;
      return ask();
    }
    trying.current = true;
    void persist().then((ok) => {
      // Retour touché une seconde fois : la question est déjà à l'écran.
      if (!trying.current) return;
      trying.current = false;
      if (ok) repeat();
      else ask();
    });
  });
  useOnLeave(() => {
    if (held && ready) void persist();
  });

  return { dirty, saving, failed: dirty && failed === content, persist, abandon };
}
