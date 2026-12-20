import type { RequestDetail } from "@menao/validation";
import { Sparkles } from "lucide-react";
import { fr } from "@/i18n/fr";
import type { RequestSizeView } from "@/lib/artisan/request-size";
import { SheetChip, sheetCard } from "./sheet";

const t = fr.pro.onboarding.requests.size;

/**
 * « Taille estimée par MENAO » (F-334, ADR 0517) : classe et fourchette, ce sur quoi repose
 * l'estimation, et le budget du client quand il l'a donné (il passe toujours avant). Côté artisan
 * seulement ; rien sans estimation.
 */
export function RequestSizeCard({
  size,
  budget,
}: {
  size: RequestSizeView;
  budget: RequestDetail["budget"];
}) {
  return (
    <section
      aria-labelledby="request-size"
      className={`${sheetCard} !gap-2 border-2 border-primary-soft`}
    >
      <h2
        id="request-size"
        className="flex items-center gap-2 text-[0.8125rem] font-bold tracking-wide text-primary-strong uppercase"
      >
        <Sparkles aria-hidden="true" className="size-[15px]" strokeWidth={2.2} />
        {t.title}
      </h2>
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
    </section>
  );
}
