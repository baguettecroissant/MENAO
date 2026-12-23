import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { fr } from "@/i18n/fr";
import { LOGO_SYMBOL, LOGO_WORDMARK } from "@/lib/logo-paths";
import { theme } from "@/ui/theme";

/** Logo MENAO (toit et sourire), mêmes tracés que sur le site. */
export function LogoMark({
  size = 40,
  tone = "brand",
}: {
  size?: number;
  tone?: "brand" | "white";
}) {
  const g = LOGO_SYMBOL.gradient;
  const fill = tone === "white" ? "#ffffff" : "url(#menao)";
  // Décoratif : masqué des lecteurs d'écran (aria-hidden, compris par iOS, Android et le web).
  return (
    <View aria-hidden>
      <Svg width={size} height={(size * 28) / 32} viewBox={LOGO_SYMBOL.viewBox} fill="none">
        {tone === "brand" && (
          <Defs>
            <LinearGradient
              id="menao"
              x1={g.x1}
              y1="0"
              x2={g.x2}
              y2="0"
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={g.from} />
              <Stop offset="1" stopColor={g.to} />
            </LinearGradient>
          </Defs>
        )}
        <Path d={LOGO_SYMBOL.roof} fill={fill} />
        <Path d={LOGO_SYMBOL.smile} fill={fill} />
      </Svg>
    </View>
  );
}

/** Mot « menao » du logo, dessiné (pas une police). Les lettres rondes débordent un peu du cadre. */
export function LogoWordmark({ height, color }: { height: number; color: string }) {
  const width = (height * LOGO_WORDMARK.width) / LOGO_WORDMARK.height;
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`-2 -2 ${LOGO_WORDMARK.width + 4} ${LOGO_WORDMARK.height + 4}`}
      aria-hidden
    >
      <Path d={LOGO_WORDMARK.d} fill={color} />
    </Svg>
  );
}

/**
 * Logo complet (dessin puis « menao »), comme l'en-tête du site : haut des écrans de connexion et
 * d'inscription (refonte « Nette », lot 13). Lu « MENAO » par les lecteurs d'écran.
 */
export function Logo({ size = 30, tone = "brand" }: { size?: number; tone?: "brand" | "white" }) {
  return (
    <View role="img" aria-label={fr.brand} style={styles.logo}>
      <LogoMark size={size} tone={tone} />
      <LogoWordmark
        height={Math.round(size * 0.55)}
        color={tone === "white" ? "#ffffff" : theme.colors.foreground}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  logo: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing(2),
    alignSelf: "flex-start",
  },
});
