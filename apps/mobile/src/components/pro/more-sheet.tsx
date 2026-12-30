import { teamCan, type TeamPermission } from "@menao/core";
import { router, type Href } from "expo-router";
import { ChevronRight, LifeBuoy, UserRound } from "lucide-react-native";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { MORE_ITEMS, Note, Sign, type Item } from "@/components/pro/pro-menu";
import { RealObject } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { loadProMenu } from "@/lib/pro-menu";
import { useProfileSummary } from "@/lib/profile-summary";
import { useFocusData } from "@/lib/use-focus-data";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proMenu;
const { colors, font, radius, spacing } = theme;
const OBJECT = 54;

/**
 * Le reste de l'espace artisan (F-456, ADR 0619), ouvert par le rond en haut à droite : la plaque de
 * l'entreprise, les rubriques qui ne sont pas dans la barre du bas, puis le compte et l'aide. Aucun
 * lien d'abonnement (CLAUDE.md règle 10).
 */
export function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [menu, reload] = useFocusData(loadProMenu, undefined, "tab:menu");
  const person = useProfileSummary();
  useEffect(() => {
    if (open) void reload();
  }, [open, reload]);
  const position = menu?.position ?? null;
  const can = (permissions?: readonly TeamPermission[]) =>
    !permissions || !position || permissions.some((p) => teamCan(position, p));
  const items = MORE_ITEMS.filter((item) => can(item.team));
  function go(href: Href) {
    onClose();
    router.push(href);
  }
  return (
    <BottomSheet
      visible={open}
      onClose={onClose}
      title={fr.proMe.menu}
      closeLabel={fr.proQuickActions.close}
      large
      heading={<Sign menu={menu ?? null} onPress={() => go("/pro-disponibilites")} />}
    >
      <View style={styles.content}>
        {menu?.visibility ? <Note visibility={menu.visibility} onGo={go} /> : null}
        <View role="navigation" aria-label={t.label} style={styles.grid}>
          {items.map((item) => (
            <Tile
              key={item.key}
              item={item}
              // Quatre rubriques : deux par ligne. Trois : la première prend toute la largeur.
              wide={item.key === items[0]?.key && items.length % 2 === 1}
              count={item.badge ? (menu?.badges[item.badge] ?? 0) : 0}
              onPress={() => go(item.href)}
            />
          ))}
        </View>
        <View>
          {[
            {
              key: "compte",
              icon: UserRound,
              label: person?.name ?? fr.proMe.title,
              href: "/compte" as const,
            },
            { key: "aide", icon: LifeBuoy, label: t.help, href: "/aide" as const },
          ].map(({ key, icon: Icon, label, href }, i) => (
            <Tappable
              key={key}
              role="link"
              onPress={() => go(href)}
              scaleTo={0.985}
              style={[styles.line, i > 0 && styles.separator]}
            >
              <Icon size={22} color={colors["primary-strong"]} />
              <Text style={styles.lineText}>{label}</Text>
              <ChevronRight size={20} color={colors["subtle-foreground"]} />
            </Tappable>
          ))}
        </View>
      </View>
    </BottomSheet>
  );
}

function Tile({
  item,
  count,
  wide,
  onPress,
}: {
  item: Item;
  count: number;
  /** Toute la largeur, l'objet à gauche : la rubrique la plus utile. */
  wide: boolean;
  onPress: () => void;
}) {
  return (
    <Tappable
      role="link"
      aria-label={count > 0 ? `${item.label}, ${t.toDo(count)}` : item.label}
      onPress={onPress}
      scaleTo={0.97}
      style={[styles.tile, wide && styles.wide]}
    >
      <View style={styles.object} pointerEvents="none">
        <RealObject
          name={item.object}
          width={OBJECT}
          height={OBJECT - 4}
          // Le combiné occupe peu de place dans son image.
          style={item.object === "combine" ? styles.big : undefined}
        />
      </View>
      <Text style={[styles.tileText, wide && styles.wideText]} numberOfLines={1}>
        {item.label}
      </Text>
      {count > 0 ? (
        <View style={[styles.count, wide && styles.wideCount]}>
          <Text allowFontScaling={false} style={styles.countText}>
            {count > 99 ? "99+" : count}
          </Text>
        </View>
      ) : null}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing(3.5), paddingTop: spacing(1), paddingBottom: spacing(1) },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2.5) },
  tile: {
    flexBasis: "46%",
    flexGrow: 1,
    minHeight: 112,
    justifyContent: "space-between",
    gap: spacing(2),
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: "0 1px 2px rgba(60, 44, 14, 0.06), 0 14px 26px -18px rgba(60, 44, 14, 0.34)",
  },
  wide: { flexBasis: "100%", minHeight: 82, flexDirection: "row", alignItems: "center", gap: 14 },
  wideText: { flex: 1, fontSize: 18 },
  wideCount: { position: "relative", top: 0, right: 0 },
  object: { width: OBJECT, height: OBJECT, alignItems: "center", justifyContent: "center" },
  big: { transform: [{ scale: 1.3 }] },
  tileText: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  count: {
    position: "absolute",
    top: 12,
    right: 12,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
  countText: { fontFamily: font.bold, fontSize: 13, color: "#ffffff" },
  line: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 4,
  },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  lineText: { flex: 1, fontFamily: font.medium, fontSize: 16, color: colors.foreground },
});
