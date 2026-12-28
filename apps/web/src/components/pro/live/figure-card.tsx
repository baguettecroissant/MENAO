import type { ReactNode } from "react";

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
