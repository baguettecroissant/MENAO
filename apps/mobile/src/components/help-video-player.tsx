import { X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { fr } from "@/i18n/fr";
import { useDismissable } from "@/lib/dismiss-sheets";
import { theme } from "@/ui/theme";

const { colors, spacing } = theme;

/** Page d'une seule vidéo, lancée tout de suite ; elle prévient quand elle est finie. */
const page = (video: string, poster: string) => `<!doctype html>
<html lang="fr">
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000}video{width:100%;height:100%;object-fit:contain}</style>
</head>
<body>
<video src="${video}" poster="${poster}" autoplay playsinline controls controlslist="nodownload noremoteplayback"></video>
<script>document.querySelector("video").addEventListener("ended",()=>window.ReactNativeWebView.postMessage("fin"))</script>
</body>
</html>`;

/**
 * Vidéo d'aide en plein écran dans l'application (ADR 0526) : lecture au premier appui, sans passer
 * par le navigateur ni montrer l'adresse du fichier. Se ferme seule à la fin.
 */
export function HelpVideoPlayer({
  title,
  video,
  poster,
  onClose,
}: {
  title: string;
  video: string;
  poster: string;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  useDismissable(true, onClose);
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen} aria-label={title}>
          <View style={styles.bar}>
            <Pressable
              role="button"
              aria-label={fr.proHelp.close}
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            >
              <X size={24} color={colors["primary-foreground"]} />
            </Pressable>
          </View>
          <View style={styles.player}>
            <WebView
              source={{ html: page(video, poster), baseUrl: new URL(video).origin }}
              style={styles.web}
              // Rien d'autre que la vidéo : la page ne mène nulle part.
              setSupportMultipleWindows={false}
              allowsInlineMediaPlayback
              allowsFullscreenVideo
              mediaPlaybackRequiresUserAction={false}
              scrollEnabled={false}
              bounces={false}
              onLoadEnd={() => setLoading(false)}
              onMessage={onClose}
            />
            {loading ? (
              <View style={styles.loading} pointerEvents="none">
                <ActivityIndicator color={colors["primary-foreground"]} />
              </View>
            ) : null}
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000" },
  bar: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: spacing(2) },
  close: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
  player: { flex: 1 },
  web: { flex: 1, backgroundColor: "#000000" },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});
