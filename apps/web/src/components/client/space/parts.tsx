import {
  CLIENT_GAUGE_STEPS,
  clientChantierGauge,
  tradeDomain,
  type ChantierStatus,
} from "@menao/core";
import { LOGEMENT_COLORS, tradeColor } from "@menao/ui-tokens";
import { fr } from "@/i18n/fr";
import { TRADE_IMAGES } from "@/lib/site/images";

const t = fr.clientSpace;

/** Photo réduite d'un métier (public/images/metiers), ou null. */
export function tradePhoto(code: string | null | undefined): string | null {
  const image = code ? TRADE_IMAGES[code] : undefined;
  return image ? image.replace(/\.webp$/, "-400.webp") : null;
}

/** Pastille du métier, à sa couleur (F-237) : le domaine (« Plomberie »), sinon le libellé. */
export function TradePill({
  code,
  label,
  small = false,
  className = "",
}: {
  code: string | null | undefined;
  label?: string | null;
  small?: boolean;
  className?: string;
}) {
  const text = tradeDomain(code) ?? label;
  if (!text) return null;
  const { fg, bg } = tradeColor(code);
  return (
    <span
      style={{ color: fg, backgroundColor: bg }}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-bold whitespace-nowrap ${
        small ? "px-2 py-0.5 text-[0.71875rem]" : "px-2.5 py-1 text-[0.78125rem]"
      } ${className}`}
    >
      <span aria-hidden="true" className="size-[7px] rounded-full bg-current" />
      {text}
    </span>
  );
}

/**
 * Illustration au trait de la maison, fenêtres éclairées, rouleau et clé (lot 96) : pas de
 * personnage. Blanche sur le bandeau bleu, violette pour « Mon logement ».
 */
export function HouseIllustration({
  className = "",
  stroke = "#ffffff",
  fill = "rgba(255,255,255,0.14)",
  light = LOGEMENT_COLORS.light,
}: {
  className?: string;
  stroke?: string;
  fill?: string;
  light?: string;
}) {
  return (
    <svg
      viewBox="0 0 260 200"
      fill="none"
      stroke={stroke}
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <line x1="18" y1="182" x2="242" y2="182" strokeDasharray="2 9" />
      <path d="M62 98v84h116V98" fill={fill} />
      <polyline points="46 104 120 40 194 104" />
      <path d="M150 66V48h16v32" />
      <rect x="74" y="112" width="26" height="24" rx="3" fill={light} />
      <line x1="87" y1="112" x2="87" y2="136" />
      <line x1="74" y1="124" x2="100" y2="124" />
      <rect x="140" y="112" width="26" height="24" rx="3" fill={light} />
      <line x1="153" y1="112" x2="153" y2="136" />
      <line x1="140" y1="124" x2="166" y2="124" />
      <path d="M107 182v-40a3 3 0 0 1 3-3h20a3 3 0 0 1 3 3v40" />
      <circle cx="127" cy="162" r="1.5" fill={stroke} />
      <rect x="200" y="116" width="36" height="14" rx="5" fill={fill} />
      <path d="M236 123h6v14h-24v10" />
      <rect x="214" y="147" width="8" height="30" rx="3" />
      <path d="M30 150l14 14M26 146a7 7 0 0 0 9-9l-4 4-4-1-1-4 4-4a7 7 0 0 0-9 9l12 12" />
      <path d="M36 52v10M31 57h10M214 42v8M210 46h8" strokeWidth={2.5} />
      <circle cx="196" cy="24" r="3" strokeWidth={2} />
      <circle cx="60" cy="30" r="2.5" strokeWidth={2} />
    </svg>
  );
}

/**
 * Jauge Devis / Signé / Travaux / Réception (`clientChantierGauge`) : étapes franchies pleines,
 * étape en cours à moitié et en gras.
 */
export function ChantierGauge({ status }: { status: ChantierStatus }) {
  const current = clientChantierGauge(status);
  if (current === null) return null;
  return (
    <div role="group" aria-label={t.gauge.label} className="flex flex-col gap-1.5">
      <div aria-hidden="true" className="grid grid-cols-4 gap-1">
        {CLIENT_GAUGE_STEPS.map((step, i) => (
          <span key={step} className="h-1 overflow-hidden rounded-full bg-border/80">
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: i < current ? "100%" : i === current ? "50%" : "0%" }}
            />
          </span>
        ))}
      </div>
      <ol className="grid grid-cols-4 gap-1 text-xs">
        {CLIENT_GAUGE_STEPS.map((step, i) => (
          <li
            key={step}
            aria-current={i === current ? "step" : undefined}
            className={i === current ? "font-bold text-foreground" : "text-muted-foreground"}
          >
            {t.gauge.steps[step]}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Pastille d'une icône de rubrique, à la couleur de la rubrique. */
export function IconChip({
  color,
  children,
  className = "size-9 rounded-[0.6875rem]",
}: {
  color: { fg: string; bg: string };
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{ color: color.fg, backgroundColor: color.bg }}
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
    >
      {children}
    </span>
  );
}
