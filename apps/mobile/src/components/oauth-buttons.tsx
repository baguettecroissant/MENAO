import type { OAuthProvider } from "@menao/core";
import { useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { deskStyles, useOnTable } from "@/components/scene/desk";
import { fr } from "@/i18n/fr";
import { oauthProviders } from "@/lib/env";
import { signInWithProvider } from "@/lib/oauth";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.oauth;
const { colors, font, radius, spacing } = theme;

/**
 * « Continuer avec Google / Apple » pour les clients (ADR 0108), au-dessus du formulaire par
 * e-mail, comme sur le site. Boutons aux couleurs imposées par Google (fond blanc, « G » en
 * couleurs) et Apple (fond noir). Rien n'est affiché tant qu'aucun fournisseur n'est activé.
 * Refonte « Nette » (lot 13) : pilules de 48 px, Google bordé, séparateur « ou avec votre adresse
 * e-mail » ; Apple reste noir (seules couleurs admises par Apple pour ce bouton).
 * `prepare` : étape préalable (jeton de transfert d'une demande), renvoie un message d'erreur.
 */
export function OAuthButtons({
  onSignedIn,
  prepare,
}: {
  /** `pending` : nouveau compte, à finaliser (CGU). */
  onSignedIn: (pending: boolean) => void;
  prepare?: () => Promise<string | null>;
}) {
  const onTable = useOnTable();
  const [busy, setBusy] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (oauthProviders.length === 0) return null;
  // Apple d'abord sur iPhone, Google d'abord ailleurs (lot 100, F-244).
  const ordered =
    Platform.OS === "ios"
      ? [...oauthProviders].sort((a, b) => Number(b === "apple") - Number(a === "apple"))
      : oauthProviders;

  async function start(provider: OAuthProvider) {
    setError(null);
    setBusy(provider);
    const prepared = prepare ? await prepare() : null;
    if (prepared) {
      setBusy(null);
      return setError(prepared);
    }
    const outcome = await signInWithProvider(provider);
    setBusy(null);
    if (outcome.status === "erreur") setError(outcome.message);
    if (outcome.status === "connecte") onSignedIn(outcome.pending);
  }

  return (
    <View style={styles.wrap}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {ordered.map((provider) => {
        const google = provider === "google";
        return (
          <Pressable
            key={provider}
            role="button"
            aria-label={t[provider]}
            aria-busy={busy === provider}
            disabled={busy !== null}
            onPress={() => start(provider)}
            style={({ pressed }) => [
              styles.button,
              google ? styles.google : styles.apple,
              (pressed || busy !== null) && styles.pressed,
            ]}
          >
            {busy === provider ? (
              <ActivityIndicator color={google ? colors.foreground : "#ffffff"} />
            ) : (
              <>
                {google ? <GoogleLogo /> : <AppleLogo />}
                <Text style={[styles.label, google ? styles.googleLabel : styles.appleLabel]}>
                  {t[provider]}
                </Text>
              </>
            )}
          </Pressable>
        );
      })}
      <View style={styles.separator}>
        <View style={[styles.line, onTable && styles.lineTable]} />
        <Text style={[styles.separatorText, onTable && deskStyles.whiteLabel]}>{t.orEmail}</Text>
        <View style={[styles.line, onTable && styles.lineTable]} />
      </View>
    </View>
  );
}

function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

function AppleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        fill="#ffffff"
        d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing(3) },
  button: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing(5),
  },
  google: { backgroundColor: colors.surface, borderColor: colors["border-strong"] },
  apple: { backgroundColor: "#000000", borderColor: "#000000" },
  pressed: { opacity: 0.7 },
  label: { fontFamily: font.semibold, fontSize: 15 },
  googleLabel: { color: colors.foreground },
  appleLabel: { color: "#ffffff" },
  separator: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    marginVertical: spacing(1),
  },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  lineTable: { backgroundColor: "rgba(255, 255, 255, 0.4)" },
  separatorText: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
});
