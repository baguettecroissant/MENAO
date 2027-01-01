import { VISIT_CALL, VISIT_CALL_TEXTS as t, canCallAgain, visitCallResult } from "@menao/core";
import { PhoneOutgoing } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useAssistant } from "@/lib/assistant";
import { formatTime } from "@/lib/format";
import { loadVisitCall, startVisitCall, type VisitCallState } from "@/lib/visit-call";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font } = theme;

/**
 * « Faire appeler par Manon » dans la fiche d'une visite à venir (F-508, ADR 0667) : l'appel part sur
 * ce geste, l'écran suit l'appel et montre la réponse. Rien ne s'affiche sans le droit de la formule.
 */
export function VisitCallBox({
  appointmentId,
  onAnswered,
}: {
  appointmentId: string;
  onAnswered?: () => void;
}) {
  const { name } = useAssistant();
  const [state, setState] = useState<VisitCallState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const answered = useRef(onAnswered);
  useEffect(() => {
    answered.current = onAnswered;
  }, [onAnswered]);

  useEffect(() => {
    let on = true;
    void loadVisitCall(appointmentId)
      .then((s) => on && setState(s))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [appointmentId]);

  const call = state?.call ?? null;
  const live = call?.status === "lance";
  // Appel en cours : relu toutes les trois secondes, puis l'agenda se relit une fois.
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      void loadVisitCall(appointmentId)
        .then((s) => {
          setState(s);
          if (s.call?.status !== "lance") answered.current?.();
        })
        .catch(() => undefined);
    }, VISIT_CALL.pollMs);
    return () => clearInterval(timer);
  }, [live, appointmentId]);

  if (!state?.included) return null;

  async function start() {
    setError(null);
    setStarting(true);
    try {
      setError(await startVisitCall(appointmentId));
      setState(await loadVisitCall(appointmentId));
    } catch {
      setError(t.refusals.indisponible);
    } finally {
      setStarting(false);
    }
  }

  return (
    <View style={styles.box}>
      {call ? (
        <View aria-live="polite" style={styles.result}>
          {live ? (
            <>
              <View style={styles.row}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.strong}>{t.live(name)}</Text>
              </View>
              <Text style={styles.muted}>{t.liveHint}</Text>
            </>
          ) : call ? (
            <Text style={styles.strong}>{visitCallResult(call, name, formatTime(call.at))}</Text>
          ) : null}
          {call?.note ? <Text style={styles.note}>{t.told(call.note)}</Text> : null}
        </View>
      ) : null}
      {!call || canCallAgain(call) ? (
        <Pressable
          role="button"
          disabled={starting}
          aria-busy={starting}
          onPress={() => void start()}
          style={({ pressed }) => [styles.button, (starting || pressed) && styles.pressed]}
        >
          <PhoneOutgoing size={17} color={colors.foreground} />
          <Text style={styles.buttonText}>
            {starting ? t.starting : call ? t.again(name) : t.start(name)}
          </Text>
        </Pressable>
      ) : null}
      {call ? null : <Text style={styles.muted}>{t.hint(name)}</Text>}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  result: { gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  strong: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14.5, color: colors.foreground },
  note: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  muted: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  buttonText: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  pressed: { opacity: 0.7 },
});
