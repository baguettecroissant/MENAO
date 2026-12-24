import { Search } from "lucide-react";
import Link from "next/link";
import { ButtonLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { LostScene } from "../site-decors/lost/lost-scene";

const t = fr.notFound;

/**
 * Page introuvable (404) aux couleurs MENAO, en français : la scène et les liens utiles. `alone` :
 * hors du site vitrine, avec le logo seul en guise d'en-tête.
 */
export function NotFoundView({ alone = false }: { alone?: boolean }) {
  return (
    <LostScene
      alone={alone}
      eyebrow={t.code}
      title={t.title}
      text={t.text}
      actions={
        <>
          <ButtonLink href="/" size="lg">
            {t.home}
          </ButtonLink>
          <Link href="/recherche" className="sd-quiet">
            {t.search}
            <Search aria-hidden="true" className="size-4" />
          </Link>
        </>
      }
      foot={
        <Link href="/contact" className={`lo-foot rounded-sm ${focusRing}`}>
          {t.help}
        </Link>
      }
    />
  );
}
