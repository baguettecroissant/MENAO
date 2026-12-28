import type { VisitConfirmation } from "@menao/core";
import { Check, Clock, Undo2 } from "lucide-react";
import { fr } from "@/i18n/fr";

const tb = fr.pro.agenda.board;

const MARKS = {
  confirme: { icon: Check, color: "#15803d" },
  en_attente: { icon: Clock, color: "#4a5263" },
  a_decaler: { icon: Undo2, color: "#b91c1c" },
} as const;

/**
 * Pastille blanche de la réponse du client sur la carte d'une visite (F-333) : coche « Confirmé »,
 * horloge « En attente », flèche « À décaler ». `withText` : avec le mot court (fiche).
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
