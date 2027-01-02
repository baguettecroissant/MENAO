import { RealObject } from "@/components/objects/objects";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.gone;

/** Page disparue, dans l'espace artisan (F-465) : le menu et l'assistante restent en place. */
export default function ProNotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <RealObject name="carnet" className="size-28" />
      <h1 className="text-[1.75rem] leading-tight sm:text-[2rem]">{t.pageTitle}</h1>
      <p className="max-w-md text-[0.9375rem] text-label">{t.pageText}</p>
      <ButtonLink href={"/pro/tableau-de-bord" as AnyRoute}>{t.home}</ButtonLink>
    </main>
  );
}
