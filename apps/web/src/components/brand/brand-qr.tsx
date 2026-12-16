import { LOGO_SYMBOL } from "@/components/brand/logo-paths";
import type { CSSProperties } from "react";
import type { QrData } from "@/lib/qr";

const NIGHT = "#111728";
const BLUE = "#4869f6";

/**
 * QR code à la marque MENAO (maquette du lot 92, ADR 0429) : modules liés bleu nuit, trois yeux
 * arrondis au bleu MENAO, symbole au centre. Fond blanc compris : à poser tel quel, sur une carte
 * claire comme sur un fond nuit.
 */
export function BrandQr({
  qr,
  label,
  className,
  size,
  style,
}: {
  qr: QrData;
  label: string;
  className?: string;
  /** Taille fixe en pixels (cartes à imprimer) ; sinon la classe décide. */
  size?: number;
  style?: CSSProperties;
}) {
  const { at, side } = qr.logo;
  const pad = side * 0.07;
  const mark = side * 0.62;
  return (
    <svg
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      role="img"
      aria-label={label}
      className={className}
      width={size}
      height={size}
      style={style}
    >
      <rect width={qr.size} height={qr.size} fill="#ffffff" />
      <path d={qr.path} fill={NIGHT} />
      {qr.eyes.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width={7} height={7} rx={2.1} fill={BLUE} />
          <rect x={x + 1} y={y + 1} width={5} height={5} rx={1.2} fill="#ffffff" />
          <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.9} fill={BLUE} />
        </g>
      ))}
      {side > 0 && (
        <>
          <rect
            x={at + pad}
            y={at + pad}
            width={side - pad * 2}
            height={side - pad * 2}
            rx={side * 0.26}
            fill="#ffffff"
          />
          {/* Symbole MENAO (même tracé que LogoMark), en bleu plein pour rester net en petit. */}
          <svg
            x={at + (side - mark) / 2}
            y={at + (side - (mark * 28) / 32) / 2}
            width={mark}
            height={(mark * 28) / 32}
            viewBox="0 0 32 28"
            fill="none"
          >
            <path
              d={LOGO_SYMBOL.roof}
              stroke={BLUE}
              strokeWidth={LOGO_SYMBOL.roofWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={LOGO_SYMBOL.smile}
              stroke={BLUE}
              strokeWidth={LOGO_SYMBOL.smileWidth}
              strokeLinecap="round"
            />
          </svg>
        </>
      )}
    </svg>
  );
}
