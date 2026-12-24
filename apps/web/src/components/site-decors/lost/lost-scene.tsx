import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { Shot } from "../../decors/page/shot";
import { SceneHero } from "../scene-hero";
import haut from "./assets/briques-haut.avif";
import large from "./assets/briques-large.avif";
import "./lost.css";

const BRICKED: Shot = { wide: large, tall: haut };

/**
 * Une porte murée par erreur, la truelle encore au pied : la page qui n'existe pas (404) et celle
 * qui a eu un imprévu. `alone` : sans l'en-tête du site, le logo ramène à l'accueil.
 */
export function LostScene({
  eyebrow,
  title,
  text,
  actions,
  foot,
  alone = false,
}: {
  eyebrow?: string;
  title: string;
  text: string;
  actions: ReactNode;
  foot?: ReactNode;
  alone?: boolean;
}) {
  return (
    <main className="sd-main lo-page" data-alone={alone ? "" : undefined}>
      {alone && (
        <Link href="/" aria-label={fr.notFound.logo} className={`lo-logo rounded-md ${focusRing}`}>
          <Logo className="text-[1.875rem] lg:text-[2.375rem] 3xl:text-[3rem]" />
        </Link>
      )}
      <SceneHero
        id="imprevu-titre"
        eyebrow={eyebrow}
        title={title}
        subtitle={text}
        actions={actions}
        foot={foot}
        shot={BRICKED}
        wall="245 180 82"
        floor="#cdb195"
        wideAt="50% 58%"
        tallAt="50% 100%"
        textWidth="44%"
      />
    </main>
  );
}
