import type { VisitConfirmation } from "@menao/core";
import { Check, Clock, Undo2 } from "lucide-react";
import { fr } from "@/i18n/fr";
import { LAYERS, LOOKS, type Layer } from "./look";

const tb = fr.pro.agenda.board;

const MARKS = {
  confirme: { icon: Check, color: "#15803d" },
  en_attente: { icon: Clock, color: "#4a5263" },
  a_decaler: { icon: Undo2, color: "#b91c1c" },
} as const;

/**
 * Pastille blanche de la réponse du client sur le bloc d'une visite (F-333) : coche « Confirmé »,
 * horloge « En attente », flèche « À décaler ». `withText` : avec le mot court (fiche, liste).
 */
export function ConfirmationMark({
  value,
  withText = false,
  className = "",
}: {
  value: VisitConfirmation;
  withText?: boolean;
  className?: string;
}) {
  const { icon: Icon, color } = MARKS[value];
  const label = tb.confirmation[value];
  if (withText) {
    return (
      <span
        className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-pill border border-border bg-white px-2 text-xs font-bold ${className}`}
        style={{ color }}
      >
        <Icon aria-hidden="true" className="size-3.5" strokeWidth={3} />
        {tb.confirmationShort[value]}
      </span>
    );
  }
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-white shadow-sm ${className}`}
      style={{ color }}
    >
      <Icon aria-hidden="true" className="size-3" strokeWidth={3} />
    </span>
  );
}

/**
 * Légende en haut de l'agenda (F-333) : une pastille pleine par type, avec son icône, puis la
 * réponse du client. Les calques masqués restent dans la légende, en retrait.
 */
export function AgendaLegend({ hidden }: { hidden?: ReadonlySet<Layer> }) {
  return (
    <ul
      aria-label={tb.legendLabel}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.8125rem] font-semibold"
    >
      {LAYERS.map((layer) => {
        const { block, icon: Icon } = LOOKS[layer];
        return (
          <li
            key={layer}
            className={`inline-flex h-7 items-center gap-1.5 rounded-pill px-2.5 ${hidden?.has(layer) ? "opacity-40" : ""}`}
            style={block}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            {tb.legend[layer]}
          </li>
        );
      })}
      {(["confirme", "en_attente", "a_decaler"] as const).map((c) => (
        <li key={c} className="inline-flex items-center gap-1.5 text-label">
          <span aria-hidden="true" className="inline-flex">
            <ConfirmationMark value={c} className="border border-border" />
          </span>
          {tb.confirmationShort[c]}
        </li>
      ))}
    </ul>
  );
}
