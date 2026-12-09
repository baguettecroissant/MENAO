import {
  ARTISAN_STAGES,
  RESPONSE_URGENT_HOURS,
  responseWindow,
  type ArtisanStage,
} from "@menao/core";
import { STAGE_COLORS, tradeColor } from "@menao/ui-tokens";
import { DEFAULT_TRADE_VISUAL, TRADE_VISUALS } from "@/components/site/trade-visuals";
import { fr } from "@/i18n/fr";
import { formatMonthShort } from "@/lib/format";

/**
 * Briques de l'espace pro « vivant » sur le site (lot 102, F-246, ADR 0444), reprises de l'appli
 * (lot 101) : étape du chantier en couleur, barres d'étapes, tuile du métier, anneau du délai de
 * réponse et barres des encaissements. Couleurs : @menao/ui-tokens (STAGE_COLORS, tradeColor).
 */

const t = fr.proLive;
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

export const STAGE_COUNT = ARTISAN_STAGES.length;

/** Numéro (1 à 6) d'une étape. */
export const stageNumber = (stage: ArtisanStage) => ARTISAN_STAGES.indexOf(stage) + 1;

/** Pastille « Étape 4 sur 6 · Travaux » (ou seulement le nom de l'étape, `short`). */
export function StageTag({
  stage,
  status,
  short = false,
  onImage = false,
}: {
  stage: ArtisanStage;
  /** État du chantier : « Acompte reçu », « Date fixée » plutôt que « Signé » (F-268). */
  status?: string;
  short?: boolean;
  /** Sur une photo : fond blanc presque opaque, texte de la couleur de l'étape. */
  onImage?: boolean;
}) {
  const tone = STAGE_COLORS[stage];
  const name = (status ? t.stageNow[status] : undefined) ?? t.stages[stage];
  const label = short ? name : t.stageLong(stageNumber(stage), STAGE_COUNT, name);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-xs font-bold whitespace-nowrap"
      style={{
        color: tone.fg,
        backgroundColor: onImage ? "rgba(255,255,255,0.94)" : tone.bg,
      }}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

/** Six petites barres : étapes faites et en cours dans la couleur de l'étape, les autres en gris. */
export function StageBars({ stage, className = "" }: { stage: ArtisanStage; className?: string }) {
  const index = ARTISAN_STAGES.indexOf(stage);
  const tone = STAGE_COLORS[stage];
  return (
    <span
      role="img"
      aria-label={t.stageOf(index + 1, STAGE_COUNT)}
      className={`flex gap-1 ${className}`}
    >
      {ARTISAN_STAGES.map((s, i) => (
        <span
          key={s}
          className="h-1.5 flex-1 rounded-pill"
          style={{ backgroundColor: i <= index ? tone.fg : "var(--color-border)" }}
        />
      ))}
    </span>
  );
}

/**
 * Frise des six étapes de la fiche chantier : rond coché pour les étapes faites, rond plein pour
 * l'étape en cours, gris pour la suite ; chaque étape dans sa couleur.
 */
export function StageTrack({ stage }: { stage: ArtisanStage | null }) {
  const current = stage ? ARTISAN_STAGES.indexOf(stage) : -1;
  return (
    <ol aria-label={t.stepsLabel} className="grid grid-cols-6 gap-1.5 sm:gap-2">
      {ARTISAN_STAGES.map((s, i) => {
        const tone = STAGE_COLORS[s];
        const state = i < current ? "done" : i === current ? "now" : "next";
        return (
          <li key={s} className="flex min-w-0 flex-col gap-2">
            <span
              className="h-1.5 rounded-pill"
              style={{ backgroundColor: state === "next" ? "var(--color-border)" : tone.fg }}
            />
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden="true"
                className="flex size-5 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-bold"
                style={
                  state === "next"
                    ? {
                        backgroundColor: "var(--color-background)",
                        color: "var(--color-muted-foreground)",
                      }
                    : state === "now"
                      ? {
                          backgroundColor: tone.fg,
                          color: "#fff",
                          boxShadow: `0 0 0 4px ${tone.bg}`,
                        }
                      : { backgroundColor: tone.bg, color: tone.fg }
                }
              >
                {state === "done" ? "✓" : i + 1}
              </span>
              <span
                className={`truncate text-xs sm:text-[0.8125rem] ${state === "now" ? "font-bold" : "font-semibold text-muted-foreground"}`}
                style={state === "now" ? { color: tone.fg } : undefined}
              >
                {t.stages[s]}
              </span>
              <span className="sr-only"> ({t.stepState[state]})</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Tuile du métier (icône sur fond de la couleur du métier) quand il n'y a pas de photo. */
export function TradeTile({
  trade,
  className = "size-14",
  iconClassName = "size-6",
}: {
  trade: string | null | undefined;
  className?: string;
  iconClassName?: string;
}) {
  const tone = tradeColor(trade);
  const Icon = (trade && TRADE_VISUALS[trade]?.icon) || DEFAULT_TRADE_VISUAL.icon;
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-xl ${className}`}
      style={{ backgroundColor: tone.bg, color: tone.fg }}
    >
      <Icon className={iconClassName} />
    </span>
  );
}

/** Vignette : photo si elle existe (URL signée), sinon la tuile du métier. */
export function Thumb({
  url,
  trade,
  className = "size-14",
  iconClassName,
}: {
  url: string | null | undefined;
  trade: string | null | undefined;
  className?: string;
  iconClassName?: string;
}) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13)
      <img src={url} alt="" className={`shrink-0 rounded-xl object-cover ${className}`} />
    );
  }
  return <TradeTile trade={trade} className={className} iconClassName={iconClassName} />;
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
 * Barres des encaissements des derniers mois (revenueBars, @menao/core) : mois en cours en bleu
 * soutenu, les autres en bleu clair ; montant au survol et lu par les lecteurs d'écran.
 */
export function RevenueBars({
  bars,
  height = 150,
}: {
  bars: readonly { month: string; cents: number; current: boolean }[];
  height?: number;
}) {
  const max = Math.max(1, ...bars.map((b) => b.cents));
  return (
    <ul aria-label={t.barsLabel} className="flex items-end gap-2" style={{ height: height + 22 }}>
      {bars.map((b) => {
        const amount = roundEuros.format(Math.round(b.cents / 100));
        const month = formatMonthShort(b.month);
        const share = b.cents / max;
        return (
          <li
            key={b.month}
            className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
          >
            <span className="sr-only">{t.barLabel(month, amount)}</span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1 z-10 hidden rounded-md bg-foreground px-2 py-1 text-xs font-semibold whitespace-nowrap text-surface shadow-raised group-hover:block"
            >
              {amount}
            </span>
            <span
              aria-hidden="true"
              className={`w-full max-w-10 rounded-t-[0.375rem] rounded-b-[0.125rem] motion-safe:transition-[height] motion-safe:duration-500 ${
                b.current ? "bg-primary" : "bg-primary-soft group-hover:bg-primary/40"
              }`}
              style={{ height: Math.max(4, Math.round(share * height)) }}
            />
            <span
              aria-hidden="true"
              className={`text-[0.75rem] capitalize ${b.current ? "font-bold text-foreground" : "text-muted-foreground"}`}
            >
              {month}
            </span>
          </li>
        );
      })}
    </ul>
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
