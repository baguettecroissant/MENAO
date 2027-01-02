import { RealObject } from "@/components/objects/objects";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.chantier.reviewInvite;

/** « Noter … pour son chantier » (F-28, maquette « Vue d'un chantier », chantier clôturé). */
export function ReviewInvite({
  chantierId,
  artisanName,
}: {
  chantierId: string;
  artisanName: string;
}) {
  return (
    <section
      aria-labelledby="review-invite-title"
      className="group flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card"
    >
      <div className="flex items-center gap-4">
        <RealObject name="etoile" className="size-16" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="review-invite-title" className="font-medium">
            {t.title(artisanName)}
          </h2>
          <p className="text-sm text-muted-foreground">{t.text(artisanName)}</p>
        </div>
      </div>
      <ButtonLink href={`/mon-espace/chantiers/${chantierId}/avis` as AnyRoute} size="lg" block>
        {t.cta(artisanName)}
      </ButtonLink>
    </section>
  );
}
