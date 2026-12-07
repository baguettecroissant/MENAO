import { WELCOME_SEEN_KEY } from "@menao/core";
import { router } from "expo-router";
import {
  ArrowRight,
  Building2,
  FileCheck,
  HardHat,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react-native";
import { useRef, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlueWash, LinearFill } from "@/components/client-space-kit";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { kv } from "@/lib/kv";
import { theme } from "@/ui/theme";

const w = fr.welcome;
const h = fr.home;
const { colors, font, spacing } = theme;

const HERO: ImageSourcePropType = require("../assets/home/accueil.jpg");
// Logo en verre du lot 97, au-dessus des contrôles.
const GLASS: ImageSourcePropType = require("../assets/espace/lumiere-accueil.png");
const STEP_PHOTOS: ImageSourcePropType[] = [
  require("../assets/home/etape-projet.jpg"),
  require("../assets/home/etape-artisans.jpg"),
  require("../assets/home/etape-suivi.jpg"),
];
const VERIFY_ICONS: LucideIcon[] = [Building2, ShieldCheck, FileCheck];

/**
 * Pages de bienvenue (lot 100, F-244) : trois pages à faire glisser, montrées une seule fois à la
 * première ouverture, juste après le démarrage animé. Textes et photos de l'accueil ; en bas, le
 * choix « Je cherche un artisan » ou « Je suis artisan », et la connexion.
 */
export default function Welcome() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);

  async function leave(next?: "/pro-inscription" | "/connexion") {
    await kv.set(WELCOME_SEEN_KEY, "1");
    router.replace("/accueil");
    if (next) router.push(next);
  }

  function goTo(index: number) {
    scroller.current?.scrollTo({ x: index * width, animated: true });
  }

  return (
    <View style={styles.page}>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          const index = Math.round(event.nativeEvent.contentOffset.x / width);
          if (index !== page) {
            haptic.select();
            setPage(index);
          }
        }}
        style={styles.pager}
      >
        <Slide width={width} label={w.page(1)}>
          <View style={styles.heroWrap}>
            <Image source={HERO} style={styles.fill} resizeMode="cover" alt={h.photoAlt} />
            <LinearFill
              style={styles.heroFade}
              stops={[
                [0.55, colors.background, 0],
                [0.92, colors.background, 1],
              ]}
            />
          </View>
          <View style={styles.text}>
            <View style={styles.badge}>
              <ShieldCheck size={16} color={colors.success} />
              <Text style={styles.badgeText}>{w.verifyBadge}</Text>
            </View>
            <Text role="heading" aria-level={1} style={styles.title}>
              {h.title}
            </Text>
            <Text style={styles.lead}>{h.subtitle}</Text>
          </View>
        </Slide>

        <Slide width={width} label={w.page(2)}>
          <BlueWash />
          <View style={[styles.illustration, { paddingTop: insets.top + spacing(14) }]}>
            <Image source={GLASS} style={styles.glass} resizeMode="contain" alt="" />
          </View>
          <View style={styles.text}>
            <Text role="heading" aria-level={1} style={styles.titleSmall}>
              {w.verifyTitle}
            </Text>
            {h.verify.map((item, index) => {
              const Icon = VERIFY_ICONS[index] ?? ShieldCheck;
              return (
                <View key={item.title} style={styles.proof}>
                  <View style={styles.proofIcon}>
                    <Icon size={19} color={colors.success} />
                  </View>
                  <View style={styles.proofText}>
                    <Text style={styles.proofTitle}>{item.title}</Text>
                    <Text style={styles.proofMuted}>{item.text}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </Slide>

        <Slide width={width} label={w.page(3)}>
          <View style={[styles.cards, { paddingTop: insets.top + spacing(16) }]}>
            {[0, 1, 2].map((index) => (
              <Image
                key={index}
                source={STEP_PHOTOS[index]}
                resizeMode="cover"
                alt=""
                style={[
                  styles.card,
                  index === 0 && styles.cardLeft,
                  index === 2 && styles.cardRight,
                  index === 1 && styles.cardMiddle,
                ]}
              />
            ))}
          </View>
          <View style={styles.text}>
            <Text role="heading" aria-level={1} style={styles.titleSmall}>
              {w.stepsTitle}
            </Text>
            {h.illustratedSteps.map((step, index) => (
              <View key={step.title} style={styles.step}>
                <View style={styles.stepNumber}>
                  <Text style={styles.stepNumberText}>{index + 1}</Text>
                </View>
                <View style={styles.proofText}>
                  <Text style={styles.proofTitle}>{step.title}</Text>
                  <Text style={styles.proofMuted}>{step.text}</Text>
                </View>
              </View>
            ))}
          </View>
        </Slide>
      </ScrollView>

      <Pressable
        role="button"
        onPress={() => leave()}
        hitSlop={10}
        style={[styles.skip, { top: insets.top + spacing(2) }]}
      >
        <Text style={styles.skipText}>{w.skip}</Text>
      </Pressable>

      <View style={[styles.actions, { paddingBottom: insets.bottom + spacing(4) }]}>
        <View style={styles.dots}>
          {[0, 1, 2].map((index) => (
            <Pressable
              key={index}
              role="button"
              aria-label={w.page(index + 1)}
              aria-selected={index === page}
              hitSlop={8}
              onPress={() => goTo(index)}
              style={[styles.dot, index === page && styles.dotActive]}
            />
          ))}
        </View>
        <FicheButton label={w.client} icon={ArrowRight} tall onPress={() => leave()} />
        <FicheButton
          label={w.artisan}
          icon={HardHat}
          variant="secondary"
          tall
          onPress={() => leave("/pro-inscription")}
        />
        <Pressable role="link" hitSlop={8} onPress={() => leave("/connexion")}>
          <Text style={styles.signIn}>
            {w.haveAccount} <Text style={styles.signInLink}>{w.signIn}</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function Slide({
  width,
  label,
  children,
}: {
  width: number;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.slide, { width }]} aria-label={label}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  pager: { flex: 1 },
  slide: { flex: 1, overflow: "hidden" },
  fill: { width: "100%", height: "100%" },
  heroWrap: { flex: 1, minHeight: 220 },
  // Le fondu déborde d'un point : aucun liseré de la photo sous le texte.
  heroFade: { bottom: -2 },
  illustration: { flex: 1, alignItems: "center", justifyContent: "center" },
  glass: { width: 150, height: 150 },
  // Le texte s'arrête au-dessus du bloc d'actions (environ 230 points).
  text: { gap: spacing(3), paddingHorizontal: spacing(5.5), paddingBottom: 250 },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    paddingVertical: spacing(1.75),
    paddingHorizontal: spacing(3),
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  badgeText: { fontFamily: font.semibold, fontSize: 13.5, color: colors.foreground },
  title: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 36,
    letterSpacing: -1.1,
    color: colors.foreground,
  },
  titleSmall: {
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 32,
    letterSpacing: -0.9,
    color: colors.foreground,
    marginBottom: spacing(1),
  },
  lead: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.label },
  proof: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(3.5),
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  proofIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["success-soft"],
  },
  proofText: { flex: 1, gap: 2 },
  proofTitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  proofMuted: { fontFamily: font.regular, fontSize: 13.5, color: colors["muted-foreground"] },
  cards: { flex: 1, flexDirection: "row", justifyContent: "center", alignItems: "center" },
  card: {
    width: 136,
    height: 172,
    borderRadius: 20,
    borderWidth: 4,
    borderColor: colors.surface,
    backgroundColor: colors.border,
  },
  cardLeft: { transform: [{ rotate: "-7deg" }], marginTop: spacing(5), marginRight: -40 },
  cardRight: { transform: [{ rotate: "7deg" }], marginTop: spacing(5), marginLeft: -40 },
  cardMiddle: { zIndex: 1 },
  step: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  stepNumber: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  stepNumberText: { fontFamily: font.bold, fontSize: 14, color: colors["primary-strong"] },
  skip: {
    position: "absolute",
    right: spacing(5),
    paddingVertical: spacing(1.75),
    paddingHorizontal: spacing(3.5),
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.88)",
  },
  skipText: { fontFamily: font.semibold, fontSize: 13.5, color: colors.foreground },
  actions: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    gap: spacing(3),
    paddingHorizontal: spacing(5.5),
    paddingTop: spacing(3),
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing(1.5),
    marginBottom: spacing(1),
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors["border-strong"] },
  dotActive: { width: 22, backgroundColor: colors.primary },
  signIn: {
    paddingTop: spacing(1),
    fontFamily: font.regular,
    fontSize: 14.5,
    color: colors.label,
    textAlign: "center",
  },
  signInLink: { fontFamily: font.semibold, color: colors["primary-strong"] },
});
