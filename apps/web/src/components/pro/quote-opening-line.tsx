import type { QuoteOpeningState } from "@menao/core";
import { Eye } from "lucide-react";
import { fr } from "@/i18n/fr";
import { formatDayTime } from "@/lib/format";

const t = fr.pro.clients.card;

/** Texte du suivi d'ouverture d'un devis (F-285, F-306), comme sur la carte « Mon client ». */
export function quoteOpeningText(state: NonNullable<QuoteOpeningState>): string {
  return state.kind === "opened"
    ? t.opened(state.count, formatDayTime(state.lastOpenedAt))
    : t.notOpened;
}

/** Ligne « Ouvert … » ou « Pas encore ouvert » de la fiche du chantier ; rien sans suivi. */
export function QuoteOpeningLine({ state }: { state: QuoteOpeningState }) {
  if (!state) return null;
  return (
    <div className="flex items-start gap-2.5">
      <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <p className="text-sm">
        <span className={state.kind === "opened" ? "font-semibold" : "text-muted-foreground"}>
          {quoteOpeningText(state)}
        </span>
      </p>
    </div>
  );
}
