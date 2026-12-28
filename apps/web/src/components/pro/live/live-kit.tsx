import {
  ARTISAN_STAGES,
  RESPONSE_URGENT_HOURS,
  responseWindow,
  type ArtisanStage,
} from "@menao/core";
import { TradeTools } from "@/components/objects/trade-tools";
import { fr } from "@/i18n/fr";

/**
 * Briques de l'espace pro « vivant » sur le site (lot 102, F-246, ADR 0444), reprises de l'appli
 * (lot 101) : étape du chantier en couleur, barres d'étapes, vignette, anneau du délai de réponse.
 * Couleurs : @menao/ui-tokens (STAGE_COLORS).
 */

const t = fr.proLive;

export const STAGE_COUNT = ARTISAN_STAGES.length;

/** Numéro (1 à 6) d'une étape. */
export const stageNumber = (stage: ArtisanStage) => ARTISAN_STAGES.indexOf(stage) + 1;

/** Vignette : photo si elle existe (URL signée), sinon un outil du métier. */
export function Thumb({
  url,
  trade,
  seed,
  className = "size-14 rounded-xl",
}: {
  url: string | null | undefined;
  trade: string | null | undefined;
  /** Identifiant du chantier ou de la demande : toujours le même outil. */
  seed: string;
  className?: string;
}) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13)
      <img src={url} alt="" className={`shrink-0 object-cover ${className}`} />
    );
  }
  return <TradeTools trade={trade} seed={seed} className={className} />;
}

/**
 * Anneau du délai de réponse d'une demande : il se vide avec le temps, passe au rouge sous 24 h,
 * heures restantes au centre (responseWindow, @menao/core).
 */
export function ResponseRing({
  createdAt,
  expiresAt,
  now,
  size = 48,
}: {
  createdAt: string;
  expiresAt: string;
  now: Date;
  size?: number;
}) {
  const { left, hours } = responseWindow(createdAt, expiresAt, now);
  const urgent = hours <= RESPONSE_URGENT_HOURS;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const color = urgent ? "var(--color-danger)" : "var(--color-primary)";
  return (
    <span
      role="img"
      aria-label={t.hoursLeftLabel(hours)}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--color-border)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - left)}
          className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700"
        />
      </svg>
      <span
        aria-hidden="true"
        className={`absolute text-[0.75rem] font-bold tabular-nums ${urgent ? "text-danger" : "text-foreground"}`}
      >
        {hours > 0 ? t.hoursLeft(hours) : "0"}
      </span>
    </span>
  );
}

/**
 * Anneau générique (lot 103, ADR 0445) : part remplie de 0 à 1, texte court au centre, couleur
 * CSS. Sert aux jours avant une remise, à l'avancement d'un DPGF, aux minutes de la secrétaire.
 */
export function Ring({
  share,
  label,
  color = "var(--color-primary)",
  size = 48,
  stroke = 4,
  ariaLabel,
  className = "",
}: {
  share: number;
  label?: string;
  color?: string;
  size?: number;
  stroke?: number;
  ariaLabel?: string;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const filled = Math.min(1, Math.max(0, share));
  return (
    <span
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--color-border)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - filled)}
          className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700"
        />
      </svg>
      {label && (
        <span
          aria-hidden="true"
          className="absolute text-[0.75rem] font-bold tabular-nums"
          style={{ color }}
        >
          {label}
        </span>
      )}
    </span>
  );
}
