import { router, useIsFocused, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowLeft, ListChecks } from "lucide-react-native";
import { createContext, use, useMemo, useState, type ComponentType, type ReactNode } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearFill } from "@/components/client-space-kit";
import { Logo } from "@/components/logo";
import { fr } from "@/i18n/fr";
import { goBack } from "@/lib/navigation";
import { useSession } from "@/lib/session";
import { theme } from "@/ui/theme";

const WOOD: ImageSourcePropType = require("../../../assets/scene/analysis-wood.webp");
/** La clé à l'accueil, la sacoche quand on remplit, la cour ouverte quand on arrive au bout. */
const PHOTOS = {
  key: require("../../../assets/scene/strip-key.webp"),
  bag: require("../../../assets/scene/strip-bag.webp"),
  yard: require("../../../assets/scene/strip-yard.webp"),
} satisfies Record<string, ImageSourcePropType>;
const { colors, font, spacing } = theme;

/** Barre du logo, sous l'heure. */
const BAR = 56;
/** Ce qu'on voit de la photo entre la barre et la fiche. */
const GAP = 14;
/** Coins du haut de la fiche. */
const ROUND = 34;

/** Crayon bleu et encres du papier, sur la table du visiteur. */
export const PENCIL = "#2746c9";
/** Fond de la fiche et encadrés de l'inscription. */
export const PAGE = "#faf7ef";
export const CREAM = "#f1ebdc";
export const RULE = "rgba(120, 98, 52, 0.34)";
export const INK = { strong: "#1b2233", label: "#3d3a31", muted: "#625b48" };
export const LYING = "0 1px 1px rgba(10, 18, 62, 0.34), 0 18px 32px -14px rgba(8, 14, 50, 0.66)";

type Desk = {
  /** La porte bleue de l'inscription, ou la table de l'écran d'analyse (demande d'un visiteur). */
  look: "door" | "wood";
  /** Posé directement sur la fiche crème ou la table, ou sur une carte. */
  on: "page" | "sheet";
};
const DeskContext = createContext<Desk | null>(null);
/** `null` hors du dossier : l'écran garde l'allure du reste de l'espace artisan. */
export const useDesk = () => use(DeskContext);
/** Vrai à même la fiche de l'inscription, hors d'une carte. */
export function useOnDoor(): boolean {
  const desk = useDesk();
  return desk?.look === "door" && desk.on === "page";
}

/**
 * Écran de l'inscription (F-476), comme sur le site : une bande de photo, puis une fiche crème aux
 * coins ronds, la suite de la porte bleue de la connexion. Seulement tant que l'entreprise n'est
 * pas vérifiée : ouverts ensuite depuis « Mon entreprise », les mêmes écrans gardent l'allure de
 * l'espace artisan. `always` : la charte, un document à signer, quel que soit le moment.
 */
export function withDesk<P extends object>(
  Component: ComponentType<P>,
  { always = false }: { always?: boolean } = {},
): ComponentType<P> {
  function OnDesk(props: P) {
    const { role } = useSession();
    const open = always || role === "artisan_en_attente";
    return (
      <DeskContext value={open ? DOOR : null}>
        <Component {...props} />
      </DeskContext>
    );
  }
  return OnDesk;
}

const DOOR: Desk = { look: "door", on: "page" };
const TABLE: Desk = { look: "wood", on: "page" };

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

/** Hors du dossier : une feuille du bas de l'écran, par exemple. */
export function OffDesk({ children }: { children: ReactNode }) {
  return <DeskContext value={null}>{children}</DeskContext>;
}

/** Sur une feuille : les textes repassent à l'encre. */
function OnSheet({ children }: { children: ReactNode }) {
  const desk = useDesk();
  const sheet = useMemo<Desk | null>(() => (desk ? { ...desk, on: "sheet" } : null), [desk]);
  return <DeskContext value={sheet}>{children}</DeskContext>;
}

function photoOf(pathname: string): keyof typeof PHOTOS {
  if (/^\/pro-(paiements|dossier-envoye)/.test(pathname)) return "yard";
  if (/^\/pro-(entreprise|metiers|zone|document|documents|assureur|profil-public)/.test(pathname))
    return "bag";
  return "key";
}

/** La bande de photo, le logo et l'aide ; la page défile dans la fiche. */
export function DeskFrame({ right, children }: { right?: ReactNode; children: ReactNode }) {
  const focused = useIsFocused();
  const { top: inset } = useSafeAreaInsets();
  // La photo de l'ouverture de l'écran : elle ne change pas pendant qu'un autre arrive par-dessus.
  const [photo] = useState(photoOf(usePathname()));
  const top = inset + BAR;
  return (
    <View style={styles.page}>
      {focused ? <StatusBar style="light" /> : null}
      <View aria-hidden style={[styles.strip, { height: top + GAP + ROUND }]}>
        <Image source={PHOTOS[photo]} fadeDuration={0} resizeMode="cover" style={styles.photo} />
        <LinearFill
          stops={[
            [0, "#081836", 0.74],
            [0.62, "#081836", 0.3],
            [1, "#081836", 0],
          ]}
        />
      </View>
      <View style={[styles.bar, { height: top, paddingTop: inset }]}>
        <View>
          <Logo size={30} tone="white" />
        </View>
        <View style={styles.right}>{right}</View>
      </View>
      <View style={styles.leaf}>{children}</View>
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

/** Retour en rond, à même la fiche ou la table. */
export function DeskBack({ onPress = goBack }: { onPress?: () => void }) {
  const onTable = useOnTable();
  return (
    <Pressable
      role="button"
      aria-label={fr.nav.back}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.round,
        onTable && styles.roundTable,
        pressed && styles.pressed,
      ]}
    >
      <ArrowLeft size={20} color={onTable ? "#ffffff" : colors.foreground} />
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
      <ListChecks size={16} color={colors["primary-strong"]} />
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

/** L'avancement : une barre jaune, comme sur le site. */
export function DeskProgress({ share, tone = "sun" }: { share: number; tone?: "sun" | "success" }) {
  return (
    <View aria-hidden style={styles.track}>
      <View
        style={[
          styles.fill,
          { width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%` },
          tone === "success" && styles.fillDone,
        ]}
      />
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

/** Une carte blanche de l'inscription, ou une feuille posée sur la table du visiteur. */
export function DeskSheet({
  kraft = false,
  style,
  children,
}: {
  /** Sur la table : du carton. Dans l'inscription : un encadré crème. */
  kraft?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const onTable = useOnTable();
  if (!onTable) {
    return (
      <OnSheet>
        <View style={[deskStyles.card, kraft && deskStyles.cream, style]}>{children}</View>
      </OnSheet>
    );
  }
  return (
    <OnSheet>
      <View style={[deskStyles.sheet, kraft && styles.kraft, style]}>
        {kraft ? <KraftFace /> : <PaperFace />}
        {children}
      </View>
    </OnSheet>
  );
}

/** Allure d'une carte posée à même l'écran : inscription, table du visiteur, ou rien. */
export function useDeskCard(): ViewStyle | null {
  const desk = useDesk();
  if (!desk) return null;
  return desk.look === "wood" ? deskStyles.sheet : deskStyles.card;
}

/** Réunit sur une carte ce qui, hors du dossier, se suit directement sur l'écran. */
export function DeskGroup({ children }: { children: ReactNode }) {
  const desk = useDesk();
  if (desk?.on !== "page") return children;
  return <DeskSheet style={styles.group}>{children}</DeskSheet>;
}

export const deskStyles = StyleSheet.create({
  /** Inscription : carte blanche aux coins ronds. */
  card: {
    borderWidth: 0,
    borderRadius: 24,
    backgroundColor: "#ffffff",
    boxShadow: "0 0 0 1px rgba(27, 34, 51, 0.06), 0 14px 26px -18px rgba(52, 34, 8, 0.4)",
  },
  /** Inscription : encadré crème, une aide à côté de ce qu'on remplit. */
  cream: { backgroundColor: CREAM, boxShadow: "none" },
  /** Encadré à l'intérieur d'une carte de l'inscription. */
  inset: {
    borderRadius: 18,
    borderColor: "rgba(60, 46, 16, 0.13)",
    backgroundColor: "#ffffff",
    boxShadow: "none",
  },
  sheet: { borderRadius: 6, borderWidth: 0, backgroundColor: "#fdf8eb", boxShadow: LYING },
  footer: {
    borderTopWidth: 0,
    backgroundColor: "#ffffff",
    boxShadow: "0 -14px 34px -14px rgba(52, 34, 8, 0.28)",
  },
  white: { color: "#ffffff" },
  whiteLabel: { color: "rgba(255, 255, 255, 0.94)" },
});

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#0b2f63" },
  strip: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
  photo: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  leaf: {
    flex: 1,
    marginTop: GAP,
    overflow: "hidden",
    borderTopLeftRadius: ROUND,
    borderTopRightRadius: ROUND,
    backgroundColor: PAGE,
  },
  wood: { flex: 1, backgroundColor: "#5e2f10" },
  woodEdge: { bottom: "auto" },
  woodPhoto: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing(5),
  },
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
    backgroundColor: CREAM,
  },
  roundTable: { backgroundColor: "rgba(255, 255, 255, 0.18)" },
  home: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 },
  homeText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  track: {
    height: 10,
    overflow: "hidden",
    borderRadius: 5,
    backgroundColor: "rgba(27, 34, 51, 0.09)",
  },
  fill: { height: 10, borderRadius: 5, backgroundColor: "#f5bd1c" },
  fillDone: { backgroundColor: colors.success },
  pressed: { opacity: 0.7 },
  kraft: { backgroundColor: "#dcb37a" },
  group: { padding: spacing(5), gap: spacing(4) },
});
