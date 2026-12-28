import type { RequestDetail } from "@menao/validation";
import { fr } from "@/i18n/fr";
import type { RequestSizeView } from "@/lib/artisan/request-size";
import { SheetChip } from "./sheet";

const t = fr.pro.onboarding.requests.size;

/**
 * « Taille estimée par MENAO » (F-334, ADR 0517) : classe et fourchette, ce sur quoi repose
 * l'estimation, et le budget du client quand il l'a donné (il passe toujours avant). Côté artisan
 * seulement ; rien sans estimation.
 */
export function RequestSize({
  size,
  budget,
}: {
  size: RequestSizeView;
  budget: RequestDetail["budget"];
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-display text-[1.375rem] leading-tight font-bold tracking-tight">
        {size.headline}
      </p>
      <p className="text-[0.8125rem] text-muted-foreground">
        {size.basedOn && <>{size.basedOn} </>}
        {t.notQuote}
      </p>
      {budget && (
        <div className="flex flex-col gap-1 border-t border-border pt-2">
          <p className="text-[1.0625rem] font-bold">{t.budget(t.budgets[budget])}</p>
          <p className="text-[0.8125rem] text-muted-foreground">{t.budgetFirst}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {size.inRange && <SheetChip tone="primary">{t.inRange}</SheetChip>}
        {size.confidence && <SheetChip tone="neutral">{size.confidence}</SheetChip>}
      </div>
    </div>
  );
}
