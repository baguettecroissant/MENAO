import { router, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowLeft, ListChecks } from "lucide-react-native";
import { createContext, use, useMemo, type ComponentType, type ReactNode } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearFill } from "@/components/client-space-kit";
import { Logo } from "@/components/logo";
import { fr } from "@/i18n/fr";
import { useCompanyName } from "@/lib/company-name";
import { goBack } from "@/lib/navigation";
import { useSession } from "@/lib/session";
import { theme } from "@/ui/theme";

const FOLDER: ImageSourcePropType = require("../../../assets/scene/desk-folder.webp");
const PLANK: ImageSourcePropType = require("../../../assets/scene/desk-plank.webp");
const CLIP: ImageSourcePropType = require("../../../assets/scene/desk-clip.webp");
const WOOD: ImageSourcePropType = require("../../../assets/scene/analysis-wood.webp");
const { font, spacing } = theme;

/** Barre de bouleau, sous l'heure. */
const BAR = 64;
/** Écart entre la barre et le haut de l'onglet de la chemise. */
const GAP = 6;
/** Repères de la photo, en parts de sa largeur : haut de l'onglet, bord de la chemise. */
const TAB = 0.0859;
const LIP = 0.0557;

/** Crayon bleu et encres du dossier, comme sur le site (F-348). */
export const PENCIL = "#2746c9";
export const RULE = "rgba(120, 98, 52, 0.34)";
export const INK = { strong: "#1b2233", label: "#3d3a31", muted: "#625b48" };
export const LYING = "0 1px 1px rgba(10, 18, 62, 0.34), 0 18px 32px -14px rgba(8, 14, 50, 0.66)";

type Desk = {
  /** La chemise bleue de l'inscription, ou la table de l'écran d'analyse (demande d'un visiteur). */
  look: "folder" | "wood";
  /** Nom de l'entreprise, sur l'étiquette de l'onglet. */
  name: string;
  /** Posé directement sur la chemise (écrit en blanc), ou sur une feuille (à l'encre). */
  on: "folder" | "sheet";
};
const DeskContext = createContext<Desk | null>(null);
/** `null` hors du dossier : l'écran garde l'allure du reste de l'espace artisan. */
export const useDesk = () => use(DeskContext);
/** Vrai pour un texte écrit à même la chemise, ou la table. */
export const useOnFolder = () => use(DeskContext)?.on === "folder";

/**
 * Écran de l'inscription (F-444), comme sur le site (F-348) : une chemise bleue au nom de
 * l'entreprise, ouverte sur l'établi, ses feuilles posées dessus. Seulement tant que l'entreprise
 * n'est pas vérifiée : ouverts ensuite depuis « Mon entreprise », les mêmes écrans gardent l'allure
 * de l'espace artisan. `always` : la charte, un document à signer, quel que soit le moment.
 */
export function withDesk<P extends object>(
  Component: ComponentType<P>,
  { always = false }: { always?: boolean } = {},
): ComponentType<P> {
  function OnDesk(props: P) {
    const { role } = useSession();
    const open = always || role === "artisan_en_attente";
    const name = useCompanyName(open);
    const desk = useMemo<Desk | null>(
      () => (open ? { look: "folder", name, on: "folder" } : null),
      [open, name],
    );
    return (
      <DeskContext value={desk}>
        <Component {...props} />
      </DeskContext>
    );
  }
  return OnDesk;
}

const TABLE: Desk = { look: "wood", name: "", on: "folder" };

/**
 * Suite d'une recherche pour un visiteur (F-07, F-09, F-11 ; F-444), comme sur le site : la table
 * de l'écran d'analyse reste, immobile, et tout s'y pose sur papier : la fiche à vérifier, les
 * artisans trouvés, la demande à envoyer. Un client connecté garde l'allure de son espace.
 */
export function withTable<P extends object>(Component: ComponentType<P>): ComponentType<P> {
  function OnTable(props: P) {
    const { signedIn, loading } = useSession();
    return (
      <DeskContext value={loading || signedIn ? null : TABLE}>
        <Component {...props} />
      </DeskContext>
    );
  }
  return OnTable;
}
/** Vrai sur la table du visiteur. */
export const useOnTable = () => use(DeskContext)?.look === "wood";

/** Hors de la chemise : une feuille du bas de l'écran, par exemple. */
export function OffDesk({ children }: { children: ReactNode }) {
  return <DeskContext value={null}>{children}</DeskContext>;
}

/** Sur une feuille : les textes repassent à l'encre. */
function OnSheet({ children }: { children: ReactNode }) {
  const desk = useDesk();
  const sheet = useMemo<Desk | null>(() => (desk ? { ...desk, on: "sheet" } : null), [desk]);
  return <DeskContext value={sheet}>{children}</DeskContext>;
}

function useFolder() {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = Math.max(window.width, window.height * 0.667);
  return { width, screen: window.width, edge: insets.top + BAR, inset: insets.top };
}

/** Marge du haut de la page : elle commence sous le bord de la chemise. */
export function useDeskTop(): number {
  const { width } = useFolder();
  return Math.round(GAP + width * LIP + spacing(5));
}

/** L'établi, la chemise et la barre de bouleau ; la page défile entre les deux. */
export function DeskFrame({ right, children }: { right?: ReactNode; children: ReactNode }) {
  const desk = useDesk();
  const { width, screen, edge, inset } = useFolder();
  const top = edge + GAP - width * TAB;
  return (
    <View style={styles.page}>
      <View aria-hidden style={styles.table}>
        <View style={[styles.below, { top: top + width }]} />
        <Image
          source={FOLDER}
          fadeDuration={0}
          style={[styles.folder, { top, width, height: width * 1.5 }]}
        />
        {desk?.name ? (
          <View
            style={[
              styles.label,
              {
                top: top + width * 0.0977,
                left: width * 0.1221,
                width: width * 0.166,
                height: width * 0.0449,
                paddingHorizontal: width * 0.006,
              },
            ]}
          >
            <Text
              allowFontScaling={false}
              numberOfLines={2}
              style={[
                styles.labelText,
                { fontSize: width * 0.0165, lineHeight: width * 0.0165 * 1.1 },
              ]}
            >
              {desk.name}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.bar, { height: edge, paddingTop: inset }]}>
        <Image
          source={PLANK}
          fadeDuration={0}
          resizeMode="cover"
          style={[styles.plank, { width: screen, height: edge }]}
        />
        <View>
          <Logo size={30} />
        </View>
        <View style={styles.right}>{right}</View>
      </View>
      {children}
    </View>
  );
}

/** Le bois, assombri pour que les textes blancs s'y lisent ; `band` : le résumé du besoin. */
export function TableFrame({ band, children }: { band?: ReactNode; children: ReactNode }) {
  const focused = useIsFocused();
  const { top: inset } = useSafeAreaInsets();
  return (
    <View style={styles.wood}>
      {focused ? <StatusBar style="light" /> : null}
      <Image source={WOOD} fadeDuration={0} resizeMode="cover" style={styles.woodPhoto} />
      <LinearFill
        stops={[
          [0, "#260f02", 0.8],
          [0.26, "#260f02", 0.64],
          [1, "#260f02", 0.64],
        ]}
      />
      {band}
      {children}
      {/* Les feuilles qui défilent sous l'heure se fondent dans l'ombre du haut de la table. */}
      {band ? null : (
        <LinearFill
          style={[styles.woodEdge, { height: inset + spacing(3) }]}
          stops={[
            [0, "#2e1505", 0.97],
            [0.72, "#2e1505", 0.88],
            [1, "#2e1505", 0],
          ]}
        />
      )}
    </View>
  );
}

/** Retour en rond, écrit à même la chemise. */
export function DeskBack({ onPress = goBack }: { onPress?: () => void }) {
  return (
    <Pressable
      role="button"
      aria-label={fr.nav.back}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      <ArrowLeft size={20} color="#ffffff" />
    </Pressable>
  );
}

/** « Mon inscription » : la liste des étapes. */
export function DeskHome() {
  return (
    <Pressable
      role="link"
      onPress={() => router.dismissTo("/pro")}
      hitSlop={8}
      style={({ pressed }) => [styles.home, pressed && styles.pressed]}
    >
      <ListChecks size={16} color="#ffffff" />
      <Text style={styles.homeText}>{fr.proInscription.home}</Text>
    </Pressable>
  );
}

/** Retour et « Mon inscription », en haut d'un écran sans barre d'étapes. */
export function DeskNav() {
  const { role } = useSession();
  return (
    <View style={styles.nav}>
      <DeskBack />
      {role === "artisan_en_attente" ? <DeskHome /> : null}
    </View>
  );
}

/** Le papier d'une feuille : crème, un peu plus chaud vers le bas à droite. */
export function PaperFace({ round = 6 }: { round?: number }) {
  return (
    <LinearFill
      diagonal
      stops={[
        [0, "#fffdf6"],
        [0.6, "#fdf8eb"],
        [1, "#f8f0df"],
      ]}
      style={{ borderRadius: round, overflow: "hidden" }}
    />
  );
}

/** Le carton : les encadrés sombres du reste de l'espace artisan. */
export function KraftFace({ round = 6 }: { round?: number }) {
  return (
    <LinearFill
      diagonal
      stops={[
        [0, "#e2bd8a"],
        [1, "#d3a769"],
      ]}
      style={{ borderRadius: round, overflow: "hidden" }}
    />
  );
}

/** Une feuille posée sur la chemise ; `clip` : tenue par une pince de laiton. */
export function DeskSheet({
  clip = false,
  kraft = false,
  style,
  children,
}: {
  clip?: boolean;
  kraft?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <OnSheet>
      <View style={[deskStyles.sheet, kraft && styles.kraft, clip && styles.clipped, style]}>
        {kraft ? <KraftFace /> : <PaperFace />}
        {children}
        {clip ? (
          <View aria-hidden pointerEvents="none" style={styles.clipPlace}>
            <Image source={CLIP} fadeDuration={0} style={styles.clip} />
          </View>
        ) : null}
      </View>
    </OnSheet>
  );
}

/** Réunit sur une feuille ce qui, hors du dossier, se suit directement sur l'écran. */
export function DeskGroup({ children }: { children: ReactNode }) {
  const onFolder = useOnFolder();
  if (!onFolder) return children;
  return <DeskSheet style={styles.group}>{children}</DeskSheet>;
}

export const deskStyles = StyleSheet.create({
  sheet: { borderRadius: 6, borderWidth: 0, backgroundColor: "#fdf8eb", boxShadow: LYING },
  /** Encadré à l'intérieur d'une feuille. */
  nested: { borderRadius: 6, borderColor: RULE, backgroundColor: "#fffefb", boxShadow: "none" },
  footer: {
    borderTopWidth: 0,
    backgroundColor: "#fdf8eb",
    boxShadow: "0 -12px 28px rgba(10, 18, 62, 0.42)",
  },
  white: { color: "#ffffff" },
  whiteLabel: { color: "rgba(255, 255, 255, 0.94)" },
  whiteMuted: { color: "rgba(255, 255, 255, 0.88)" },
});

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#2f54af" },
  wood: { flex: 1, backgroundColor: "#5e2f10" },
  woodEdge: { bottom: "auto" },
  woodPhoto: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  table: { ...StyleSheet.absoluteFill, overflow: "hidden", backgroundColor: "#f3cfa4" },
  below: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#2f54af" },
  folder: { position: "absolute", left: 0 },
  label: { position: "absolute", alignItems: "center", justifyContent: "center" },
  labelText: {
    fontFamily: font.semibold,
    letterSpacing: -0.1,
    textAlign: "center",
    color: INK.strong,
  },
  bar: {
    zIndex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing(4),
    backgroundColor: "#f0cd9f",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(92, 52, 14, 0.42)",
    boxShadow: "0 6px 14px rgba(20, 16, 40, 0.4)",
  },
  plank: { position: "absolute", top: 0, left: 0 },
  right: { flexDirection: "row", alignItems: "center" },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  home: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 },
  homeText: { fontFamily: font.semibold, fontSize: 14, color: "#ffffff" },
  pressed: { opacity: 0.7 },
  kraft: { backgroundColor: "#dcb37a" },
  clipped: { marginTop: 14 },
  clipPlace: { position: "absolute", top: -24, left: 0, right: 0, alignItems: "center" },
  clip: { width: 120, height: 60 },
  group: { padding: spacing(5), gap: spacing(4) },
});
