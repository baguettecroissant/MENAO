import type { QrDrawing } from "@menao/core";
import { useMemo } from "react";
import { View } from "react-native";
import Svg, { G, Path, Rect } from "react-native-svg";
import { LOGO_SYMBOL } from "@/lib/logo-paths";
import { brandQr } from "@/lib/qr";
import { theme } from "@/ui/theme";

const NIGHT = "#111728";
const BLUE = theme.colors.primary;

/**
 * QR code d'une adresse, à la marque MENAO (ADR 0429) : modules liés, trois yeux au bleu MENAO,
 * symbole au centre. Fond blanc compris : lisible par l'appareil photo, même en mode sombre.
 */
export function QrCode({ value, size, label }: { value: string; size: number; label: string }) {
  const qr = useMemo(() => brandQr(value), [value]);
  return (
    <View role="img" aria-label={label} style={{ width: size, height: size }}>
      <QrPicture qr={qr} size={size} />
    </View>
  );
}

/** Le dessin seul, déjà calculé (carte de visite : quatre modèles, un seul calcul). */
export function QrPicture({ qr, size }: { qr: QrDrawing; size: number }) {
  const { at, side } = qr.logo;
  const pad = side * 0.07;
  // Symbole MENAO : 32 × 28 dans ses propres unités, 62 % du carré dégagé.
  const k = (side * 0.62) / 32;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${qr.size} ${qr.size}`} aria-hidden>
      <Rect width={qr.size} height={qr.size} fill="#ffffff" />
      <Path d={qr.path} fill={NIGHT} />
      {qr.eyes.map(([x, y]) => (
        <G key={`${x}-${y}`}>
          <Rect x={x} y={y} width={7} height={7} rx={2.1} fill={BLUE} />
          <Rect x={x + 1} y={y + 1} width={5} height={5} rx={1.2} fill="#ffffff" />
          <Rect x={x + 2} y={y + 2} width={3} height={3} rx={0.9} fill={BLUE} />
        </G>
      ))}
      {side > 0 ? (
        <>
          <Rect
            x={at + pad}
            y={at + pad}
            width={side - pad * 2}
            height={side - pad * 2}
            rx={side * 0.26}
            fill="#ffffff"
          />
          <G
            transform={`translate(${at + (side - 32 * k) / 2} ${at + (side - 28 * k) / 2}) scale(${k})`}
          >
            <Path d={LOGO_SYMBOL.roof} fill={BLUE} />
            <Path d={LOGO_SYMBOL.smile} fill={BLUE} />
          </G>
        </>
      ) : null}
    </Svg>
  );
}
