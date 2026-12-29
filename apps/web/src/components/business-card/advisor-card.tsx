import { CARD_H, CARD_W, fitCardName, type CardNameBox } from "@menao/core";
import type { CSSProperties } from "react";
import { LOGO_SYMBOL } from "@/components/brand/logo-paths";
import type { QrData } from "@/lib/qr";
import recto from "./assets/conseiller-recto.webp";
import verso from "./assets/conseiller-verso.webp";
import { CardFace, type CardFaceName } from "./card-kit";

export type AdvisorCardData = {
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
};

export type AdvisorCardTexts = {
  role: string;
  /** Dos de la carte : « Artisans, / inscrivez-vous », puis l'adresse du site. */
  invite: readonly string[];
  site: string;
  qrAlt: string;
};

/** Encres de la carte imprimée, vues à l'écran. */
const PAPER = "#f0d1a4";
const NIGHT = "#17214a";
const BLUE = "#3d54a3";

/** Bord gauche des textes, en unités de la carte (5 par millimètre). */
const LEFT = 29.7;
const NAME_SIZE = 35.7;
/** Le nom s'arrête avant le toit du logo, l'e-mail avant son sourire. */
const NAME_WIDTH = 191;
const EMAIL_WIDTH = 230;
/** QR code de 24 mm, au milieu de son cadre en relief. */
const QR = { x: 267.75, y: 77.28, side: 120 };

const text: CSSProperties = { fontFamily: "var(--font-sans, Inter, sans-serif)" };
const display: CSSProperties = {
  fontFamily: "var(--font-display, 'Inter Tight', sans-serif)",
  fontWeight: 700,
  letterSpacing: "-0.035em",
};

/**
 * Carte de visite du commercial (F-462, ADR 0608) : la même que celle remise à l'imprimeur, logo
 * creusé dans l'enduit. Le fond vient du fichier d'impression, sans aucun nom ; les textes et le QR
 * code sont ceux du commercial, posés aux mêmes cotes.
 */
export function AdvisorCard({
  face = "recto",
  card,
  qr,
  texts,
}: {
  face?: CardFaceName;
  card: AdvisorCardData;
  qr: QrData;
  texts: AdvisorCardTexts;
}) {
  return (
    <CardFace background={PAPER} picture={(face === "recto" ? recto : verso).src}>
      {/* Lettres en SVG : posées sur leur ligne au dixième de millimètre, sur tous les navigateurs. */}
      <svg
        viewBox={`0 0 ${CARD_W} ${CARD_H}`}
        width={CARD_W}
        height={CARD_H}
        fill={NIGHT}
        style={{ position: "absolute", top: 0, left: 0, ...text }}
      >
        {face === "recto" ? (
          <Contact card={card} role={texts.role} />
        ) : (
          <>
            {texts.invite.map((line, i) => (
              <text key={line} x={LEFT} y={199.3 + i * 19.85} fontSize={14.45} fontWeight={600}>
                {line}
              </text>
            ))}
            <text x={LEFT} y={240.3} fontSize={14.45}>
              {texts.site}
            </text>
            <EngravedQr qr={qr} label={texts.qrAlt} />
          </>
        )}
      </svg>
    </CardFace>
  );
}

function Contact({ card, role }: { card: AdvisorCardData; role: string }) {
  const lines = [card.firstName, card.lastName].filter((line) => !!line) as string[];
  const box: CardNameBox = {
    width: NAME_WIDTH,
    height: NAME_SIZE,
    max: NAME_SIZE,
    min: 14,
    lines: 1,
    leading: 1,
  };
  const size = Math.min(NAME_SIZE, ...lines.map((line) => fitCardName(line, box).size));
  return (
    <>
      {lines.map((line, i) => (
        <text key={i} x={LEFT} y={104.05 + i * 35.75} fontSize={size} style={display}>
          {line}
        </text>
      ))}
      <text x={LEFT} y={164.9} fontSize={13.1}>
        {role}
      </text>
      {card.phone && (
        <text x={LEFT} y={217.85} fontSize={19.1} fontWeight={600}>
          {card.phone}
        </text>
      )}
      {card.email && (
        <text
          x={LEFT}
          y={241.65}
          fontSize={Math.min(14.45, EMAIL_WIDTH / (card.email.length * 0.6))}
          fontWeight={600}
        >
          {card.email}
        </text>
      )}
    </>
  );
}

/** Le QR code à la marque, imprimé à même l'enduit : pas de carré blanc, une seule encre. */
function EngravedQr({ qr, label }: { qr: QrData; label: string }) {
  const margin = qr.eyes[0]![0];
  const side = qr.size - margin * 2;
  const mark = qr.logo.side * 0.92;
  const markAt = qr.size / 2;
  return (
    <svg
      x={QR.x}
      y={QR.y}
      width={QR.side}
      height={QR.side}
      viewBox={`${margin} ${margin} ${side} ${side}`}
      role="img"
      aria-label={label}
    >
      <path d={qr.path} />
      {qr.eyes.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect
            x={x + 0.5}
            y={y + 0.5}
            width={6}
            height={6}
            rx={1.6}
            fill="none"
            stroke={NIGHT}
            strokeWidth={1}
          />
          <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.7} />
        </g>
      ))}
      <svg
        x={markAt - mark / 2}
        y={markAt - (mark * 28) / 64}
        width={mark}
        height={(mark * 28) / 32}
        viewBox="0 0 32 28"
        fill={BLUE}
      >
        <path d={LOGO_SYMBOL.roof} />
        <path d={LOGO_SYMBOL.smile} />
      </svg>
    </svg>
  );
}
