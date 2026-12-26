import { CARD_H, CARD_W, fitCardName, type CardNameBox, type QrDrawing } from "@menao/core";
import { createContext, use, useState, type ReactNode } from "react";
import {
  Image,
  Text,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { LogoWordmark } from "@/components/logo";
import { QrPicture } from "@/components/qr-code";
import { LOGO_SYMBOL } from "@/lib/logo-paths";
import { theme } from "@/ui/theme";

/**
 * Briques des cartes de visite de l'application (F-379, ADR 0549), les mêmes que sur le site
 * (`apps/web/src/components/business-card/card-kit.tsx`). Une face est dessinée sur 425 × 275 unités
 * puis ramenée à la largeur donnée. Couleurs fixes, quel que soit le thème de l'écran ; la carte est
 * une image : ses textes ne suivent pas la taille de texte du téléphone.
 */
const { font } = theme;

/** Les images débordent de 2 mm tout autour, comme pour l'imprimeur. */
const BLEED = 10;

export const INK = {
  night: "#0b1438",
  blue: "#4869f6",
  strong: "#3451d1",
  muted: "#5b6478",
  white: "#ffffff",
  /** Symbole MENAO sur le papier bleu nuit. */
  sky: "#86a0fb",
} as const;

export type CardFaceName = "recto" | "verso";

/** QR code de la fiche : complet, et version dense des petits formats. */
export type CardQrData = { full: QrDrawing; compact: QrDrawing };

const Scale = createContext(1);

/** Unités de la carte → points de l'écran. */
export function useUnits() {
  const scale = use(Scale);
  return (units: number) => units * scale;
}

/** Une face : un papier de couleur, l'image imprimée dessus, puis le texte. */
export function CardFace({
  width,
  background,
  picture,
  children,
}: {
  width: number;
  background: string;
  picture?: ImageSourcePropType;
  children: ReactNode;
}) {
  const k = width / CARD_W;
  return (
    <Scale value={k}>
      <View
        style={{
          width,
          height: CARD_H * k,
          overflow: "hidden",
          borderRadius: 3.5 * k,
          backgroundColor: background,
        }}
      >
        {picture ? (
          <Image
            source={picture}
            accessibilityIgnoresInvertColors
            fadeDuration={0}
            style={{
              position: "absolute",
              left: -BLEED * k,
              top: -BLEED * k,
              width: (CARD_W + 2 * BLEED) * k,
              height: (CARD_H + 2 * BLEED) * k,
            }}
          />
        ) : null}
        {children}
      </View>
    </Scale>
  );
}

type Place = Partial<
  Record<"left" | "right" | "top" | "bottom" | "width" | "height" | "gap", number>
>;

/** Élément posé sur la carte, en unités depuis ses bords. */
export function At({
  children,
  style,
  ...place
}: Place & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const z = useUnits();
  const box = Object.fromEntries(Object.entries(place).map(([key, value]) => [key, z(value)]));
  return <View style={[{ position: "absolute" }, box, style]}>{children}</View>;
}

/** Toit et sourire du logo, d'une couleur. */
function CardSymbol({ width, color }: { width: number; color: string }) {
  const z = useUnits();
  return (
    <Svg width={z(width)} height={z((width * 28) / 32)} viewBox="0 0 32 28" aria-hidden>
      <Path d={LOGO_SYMBOL.roof} fill={color} />
      <Path d={LOGO_SYMBOL.smile} fill={color} />
    </Svg>
  );
}

/** Logo MENAO ; `height` est celle du mot. */
export function CardLogo({ height, color }: { height: number; color: string }) {
  const z = useUnits();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: z(height * 0.42) }}>
      <CardSymbol width={height * 1.75} color={color} />
      <LogoWordmark height={z(height)} color={color} />
    </View>
  );
}

/** Une ligne de texte de la carte ; `leading` et `tracking` en part de la taille. */
function CardText({
  children,
  family,
  size,
  leading,
  tracking = 0,
  color,
  lines = 1,
  tight = 0,
}: {
  children: string;
  family: string;
  size: number;
  leading: number;
  tracking?: number;
  color: string;
  lines?: number;
  /** Interligne visé, s'il est plus serré que `leading` : la différence est reprise en marge. */
  tight?: number;
}) {
  const z = useUnits();
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={lines}
      style={{
        includeFontPadding: false,
        fontFamily: family,
        fontSize: z(size),
        lineHeight: z(size * leading),
        letterSpacing: z(size * tracking),
        color,
        // Un interlettrage négatif rogne la dernière lettre sur iPhone sans cette marge.
        ...(tracking < 0 ? { paddingRight: z(size * 0.08) } : null),
        ...(tight ? { marginVertical: z((size * (tight - leading)) / 2) } : null),
      }}
    >
      {children}
    </Text>
  );
}

/** Nom en grand : la coupe et la taille viennent de `packages/core`, il ne déborde jamais. */
export function CardTitle({
  name,
  color,
  leading = 1.02,
  ...box
}: { name: string; color: string } & CardNameBox) {
  const z = useUnits();
  const { size, lines } = fitCardName(name, { ...box, leading });
  return (
    // Un peu plus large que la place du nom : l'arrondi des lettres ne coupe pas la ligne.
    <View style={{ width: z(box.width * 1.05) }}>
      {lines.map((line, i) => (
        <CardText
          key={i}
          family={font.display}
          size={size}
          leading={1.3}
          tight={leading}
          tracking={-0.03}
          color={color}
        >
          {line}
        </CardText>
      ))}
    </View>
  );
}

/** Phrase du verso, à côté du QR code. */
export function CardCall({
  children,
  color,
  size,
}: {
  children: string;
  color: string;
  size: number;
}) {
  return (
    <CardText
      family={font.display}
      size={size}
      leading={1.16}
      tracking={-0.02}
      color={color}
      lines={4}
    >
      {children}
    </CardText>
  );
}

export function CardPhone({ phone, color }: { phone: string | null; color: string }) {
  if (!phone) return null;
  return (
    <CardText family={font.display} size={17.5} leading={1.15} color={color}>
      {phone}
    </CardText>
  );
}

/** Ligne courante de la carte (personne, métiers) ; rien si vide. */
export function CardLine({
  children,
  color,
  strong = false,
}: {
  children: string | null;
  color: string;
  strong?: boolean;
}) {
  if (!children) return null;
  return (
    <CardText
      family={strong ? font.semibold : font.medium}
      size={12.5}
      leading={1.3}
      color={color}
      lines={2}
    >
      {children}
    </CardText>
  );
}

/** « Artisan vérifié », signé du symbole MENAO. */
export function CardVerified({
  label,
  color,
  symbol,
}: {
  label: string | null;
  color: string;
  symbol: string;
}) {
  const z = useUnits();
  if (!label) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: z(6) }}>
      <CardSymbol width={16} color={symbol} />
      <CardText family={font.semibold} size={11.5} leading={1.2} color={color}>
        {label}
      </CardText>
    </View>
  );
}

/**
 * QR code. Sur un papier blanc, sa marge se confond avec la carte ; sur un papier de couleur, il est
 * posé dans un carré blanc. Petit format : version dense, sans symbole au centre.
 */
export function CardQr({
  qr,
  size,
  small = false,
  tile = false,
}: {
  qr: CardQrData;
  size: number;
  small?: boolean;
  tile?: boolean;
}) {
  const z = useUnits();
  return (
    <View style={{ overflow: "hidden", borderRadius: tile ? z(9) : 0 }}>
      <QrPicture qr={small ? qr.compact : qr.full} size={z(size)} />
    </View>
  );
}

/** Largeur de la marge blanche du QR code : retirée pour l'aligner à l'œil sur le texte. */
export function quietZone(qr: CardQrData, size: number, small = false): number {
  return (4 / (small ? qr.compact : qr.full).size) * size;
}

/** Logo de l'entreprise, dans sa proportion ; sur un papier de couleur, dans un carré blanc. */
export function CompanyLogo({
  uri,
  height,
  maxWidth,
  tile = false,
}: {
  uri: string;
  height: number;
  maxWidth: number;
  tile?: boolean;
}) {
  const z = useUnits();
  const [ratio, setRatio] = useState(1);
  return (
    <View
      style={
        tile
          ? {
              alignSelf: "flex-start",
              paddingVertical: z(6),
              paddingHorizontal: z(8),
              borderRadius: z(9),
              backgroundColor: INK.white,
            }
          : null
      }
    >
      <Image
        source={{ uri }}
        accessibilityIgnoresInvertColors
        resizeMode="contain"
        onLoad={(event) => {
          const { width, height: h } = event.nativeEvent.source;
          if (width && h) setRatio(width / h);
        }}
        style={{ height: z(height), width: z(Math.min(height * ratio, maxWidth)) }}
      />
    </View>
  );
}
