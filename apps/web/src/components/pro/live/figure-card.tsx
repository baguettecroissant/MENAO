import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Chiffre clé de « Ma vitrine » et « Avis » : son anneau ou son icône, l'intitulé, la valeur. */
export function FigureCard({
  visual,
  label,
  value,
  hint,
  danger = false,
  className = "",
}: {
  visual: ReactNode;
  label: string;
  value: string;
  hint: string;
  danger?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-4 shadow-card sm:gap-3.5 sm:px-[1.125rem] ${className}`}
    >
      {visual}
      <dl className="flex min-w-0 flex-col gap-0.5">
        <dt className="text-[0.8125rem] font-semibold text-label">{label}</dt>
        <dd
          className={`font-display text-[1.75rem] leading-none font-extrabold tabular-nums ${danger ? "text-danger" : ""}`}
        >
          {value}
        </dd>
        <dd className="text-[0.78rem] text-muted-foreground">{hint}</dd>
      </dl>
    </div>
  );
}

/** Icône d'un chiffre clé : neutre, rouge seulement s'il attend une action. */
export function FigureIcon({ icon: Icon, danger = false }: { icon: LucideIcon; danger?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-[2.875rem] shrink-0 items-center justify-center rounded-[0.9rem] ${danger ? "bg-danger-soft text-danger" : "bg-background text-label"}`}
    >
      <Icon className="size-[1.375rem]" />
    </span>
  );
}

/** Une ligne « intitulé, valeur » d'une liste de définitions, soulignée de sa barre (décor). */
export function MeterRow({
  label,
  value,
  percent,
  tone = "bg-success",
}: {
  label: ReactNode;
  value: ReactNode;
  /** De 0 à 100. */
  percent: number;
  /** Couleur de la barre. */
  tone?: string;
}) {
  return (
    <div className="relative flex justify-between gap-3 pb-2.5 text-[0.8125rem]">
      <dt className="truncate text-label">{label}</dt>
      <dd className="font-bold tabular-nums">
        {value}
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1 rounded-pill bg-background"
        >
          <span
            className={`block h-full rounded-pill ${tone}`}
            style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
          />
        </span>
      </dd>
    </div>
  );
}
