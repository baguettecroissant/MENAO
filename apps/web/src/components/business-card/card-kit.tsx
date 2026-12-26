import { CARD_H, CARD_W, fitCardName, type CardNameBox } from "@menao/core";
import type { CSSProperties, ReactNode } from "react";
import { BrandQr } from "@/components/brand/brand-qr";
import { LOGO_SYMBOL, LOGO_WORDMARK } from "@/components/brand/logo-paths";
import type { QrData } from "@/lib/qr";

/**
 * Briques des cartes de visite (F-379, ADR 0549). Chaque face est dessinée sur 425 × 275 unités
 * (5 par millimètre) puis ramenée à 85 × 55 mm par `zoom` (et non `transform` : à l'impression, le
 * découpage des pages suit la taille réelle). Couleurs fixes, pensées pour l'impression, quel que
 * soit le thème de l'écran.
 */
/** Les images débordent de 2 mm tout autour (fond perdu, pour un imprimeur). */
const BLEED = 10;
/** 0,7559. Sur iPhone, `zoom` laisse les lettres à leur taille : `CardFace` la leur redonne. */
const SCALE = (85 * 96) / 25.4 / CARD_W;

export const INK = {
  night: "#0b1438",
  blue: "#4869f6",
  strong: "#3451d1",
  muted: "#5b6478",
  white: "#ffffff",
} as const;

export type CardFaceName = "recto" | "verso";

/** Textes de la carte, donnés par la page (`fr`). */
export type CardTexts = {
  qrAlt: string;
  /** Phrase du verso, à côté du QR code. */
  scan: string;
};

const display: CSSProperties = {
  fontFamily: "var(--font-display, 'Inter Tight', sans-serif)",
  fontWeight: 700,
};

/** Une face de 85 × 55 mm : un papier de couleur, l'image imprimée dessus, puis le texte. */
export function CardFace({
  background,
  picture,
  children,
}: {
  background: string;
  picture?: string;
  children: ReactNode;
}) {
  return (
    <div
      className="relative h-[55mm] w-[85mm] overflow-hidden text-left [print-color-adjust:exact]"
      style={{ background, WebkitPrintColorAdjust: "exact" }}
    >
      <div
        className="absolute top-0 left-0 ios:[-webkit-text-size-adjust:calc(75.59%*var(--page-zoom,1))]"
        style={{ width: CARD_W, height: CARD_H, zoom: SCALE }}
      >
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4)
          <img
            src={picture}
            alt=""
            draggable={false}
            style={{
              position: "absolute",
              left: -BLEED,
              top: -BLEED,
              width: CARD_W + 2 * BLEED,
              height: CARD_H + 2 * BLEED,
              maxWidth: "none",
            }}
          />
        )}
        {children}
      </div>
    </div>
  );
}

/** Élément posé sur la carte, en unités depuis ses bords. */
export function At({ children, ...place }: CSSProperties & { children: ReactNode }) {
  return <div style={{ position: "absolute", ...place }}>{children}</div>;
}

/** Toit et sourire du logo, d'une couleur. */
function CardSymbol({ width, color }: { width: number; color: string }) {
  return (
    <svg
      viewBox="0 0 32 28"
      width={width}
      height={(width * 28) / 32}
      fill={color}
      aria-hidden="true"
      style={{ flex: "none" }}
    >
      <path d={LOGO_SYMBOL.roof} />
      <path d={LOGO_SYMBOL.smile} />
    </svg>
  );
}

/** Logo MENAO, lu « MENAO » ; `height` est celle du mot. */
export function CardLogo({ height, color }: { height: number; color: string }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: height * 0.42 }}>
      <CardSymbol width={height * 1.75} color={color} />
      <svg
        viewBox={LOGO_WORDMARK.viewBox}
        overflow="visible"
        height={height}
        width={(height * LOGO_WORDMARK.width) / LOGO_WORDMARK.height}
        fill={color}
        role="img"
        aria-label="MENAO"
      >
        <path d={LOGO_WORDMARK.d} />
      </svg>
    </span>
  );
}

/** Nom en grand : la coupe et la taille viennent de `packages/core`, il ne déborde jamais. */
export function CardTitle({
  name,
  color,
  leading = 1.02,
  ...box
}: { name: string; color: string } & CardNameBox) {
  const { size, lines } = fitCardName(name, { ...box, leading });
  return (
    <p
      style={{
        ...display,
        width: box.width,
        fontSize: size,
        lineHeight: leading,
        letterSpacing: "-0.03em",
        color,
      }}
    >
      {lines.map((line, i) => (
        // Hauteur de coupe agrandie, puis reprise : les jambages ne sont pas rognés.
        <span
          key={i}
          className="block overflow-hidden text-ellipsis whitespace-nowrap"
          style={{ margin: "-0.2em 0", padding: "0.2em 0" }}
        >
          {line}
          {i < lines.length - 1 && " "}
        </span>
      ))}
    </p>
  );
}

/** Phrase du verso, à côté du QR code. */
export function CardCall({
  children,
  color,
  size,
}: {
  children: ReactNode;
  color: string;
  size: number;
}) {
  return (
    <p
      className="text-balance"
      style={{ ...display, fontSize: size, lineHeight: 1.14, letterSpacing: "-0.02em", color }}
    >
      {children}
    </p>
  );
}

export function CardPhone({
  phone,
  color,
  size = 17.5,
}: {
  phone: string | null;
  color: string;
  size?: number;
}) {
  if (!phone) return null;
  return (
    <p
      className="whitespace-nowrap tabular-nums"
      style={{
        ...display,
        fontSize: size,
        lineHeight: 1.15,
        letterSpacing: "-0.012em",
        wordSpacing: "0.06em",
        color,
      }}
    >
      {phone}
    </p>
  );
}

/** Ligne courante de la carte (personne, métiers) ; rien si vide. */
export function CardLine({
  children,
  color,
  weight = 500,
  size = 12.5,
}: {
  children: string | null;
  color: string;
  weight?: number;
  size?: number;
}) {
  if (!children) return null;
  return <p style={{ fontSize: size, lineHeight: 1.3, fontWeight: weight, color }}>{children}</p>;
}

/** « Artisan vérifié », signé du symbole MENAO. */
export function CardVerified({
  label,
  color,
  symbol,
}: {
  label: string;
  color: string;
  symbol: string;
}) {
  return (
    <p
      className="flex items-center whitespace-nowrap"
      style={{ gap: 6, fontSize: 11.5, lineHeight: 1.2, fontWeight: 600, color }}
    >
      <CardSymbol width={16} color={symbol} />
      {label}
    </p>
  );
}

/**
 * QR code. Sur un papier blanc, sa marge se confond avec la carte ; sur un papier de couleur, il est
 * posé dans un carré blanc. Petit format : version dense, sans symbole au centre.
 */
export function CardQr({
  qr,
  label,
  size,
  small = false,
  tile = false,
}: {
  qr: QrData;
  label: string;
  size: number;
  small?: boolean;
  tile?: boolean;
}) {
  return (
    <span
      style={{
        display: "block",
        width: size,
        height: size,
        overflow: "hidden",
        borderRadius: tile ? 9 : 0,
      }}
    >
      <BrandQr
        qr={small ? (qr.compact ?? qr) : qr}
        label={label}
        size={size}
        style={{ display: "block" }}
      />
    </span>
  );
}

/** Largeur de la marge blanche du QR code : retirée pour l'aligner à l'œil sur le texte. */
export function quietZone(qr: QrData, size: number, small = false): number {
  return (4 / (small ? (qr.compact ?? qr) : qr).size) * size;
}

/** Logo de l'entreprise, dans sa proportion ; sur un papier de couleur, dans un carré blanc. */
export function CompanyLogo({
  src,
  height,
  maxWidth,
  tile = false,
}: {
  src: string;
  height: number;
  maxWidth: number;
  tile?: boolean;
}) {
  const image = (
    // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (spec §4.4)
    <img
      src={src}
      alt=""
      style={{
        display: "block",
        height,
        width: "auto",
        maxWidth,
        objectFit: "contain",
        objectPosition: "left center",
      }}
    />
  );
  if (!tile) return image;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "6px 8px",
        borderRadius: 9,
        background: INK.white,
      }}
    >
      {image}
    </span>
  );
}
