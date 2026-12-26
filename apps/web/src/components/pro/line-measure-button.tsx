import { dpgfUnit, lineWays } from "@menao/core";
import { Ruler } from "lucide-react";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { TenderLine } from "@/lib/artisan/tenders";

const t = fr.pro.tenders.lineMeasure;

/** Façons de mesurer ce poste sur un plan ; vide : un forfait, des heures… */
export const waysOf = (post: TenderLine) => lineWays(dpgfUnit(post.unit_label), post.designation);

/** « Mesurer sur le plan » : une règle dans la case de la quantité. */
export function MeasureButton({
  post,
  measured,
  onOpen,
}: {
  post: TenderLine;
  measured: boolean;
  onOpen: (post: TenderLine) => void;
}) {
  return (
    <button
      type="button"
      aria-label={t.openFor(post.designation)}
      title={measured ? t.again : t.open}
      onClick={() => onOpen(post)}
      className={`absolute top-1/2 left-1 flex size-8 -translate-y-1/2 items-center justify-center rounded-[0.5rem] ${focusRing} ${
        measured
          ? "bg-primary-soft text-primary-strong"
          : "text-muted-foreground hover:bg-primary-soft hover:text-primary-strong"
      }`}
    >
      <Ruler aria-hidden="true" className="size-4" />
    </button>
  );
}
