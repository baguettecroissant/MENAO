import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";
import portrait from "./manon.webp";
import { ManonStage } from "./manon-stage";
import "./manon.css";

const t = fr.pro.landing.manon;

/**
 * Manon a sa section (F-500) : une grande plaque émaillée, son portrait, cinq demandes à toucher et le
 * téléphone où elle répond. Le téléphone reprend la vraie discussion de l'espace artisan.
 */
export function ManonSection({ id }: { id: string }) {
  return (
    <section aria-labelledby={id} className="mn px-2.5 pt-24 sm:px-4 lg:pt-40">
      <div className="mn-plate">
        <span aria-hidden="true" className="mn-screws">
          <i />
          <i />
          <i />
          <i />
        </span>
        <div className="pl-grow mn-grid">
          <div className="mn-head">
            {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
            <img
              src={portrait.src}
              alt=""
              width={560}
              height={560}
              loading="lazy"
              decoding="async"
              className="mn-portrait"
            />
            <h2 id={id} className="mn-title">
              {frenchSpacing(t.title)}
            </h2>
            <p className="mn-text">{frenchSpacing(t.text)}</p>
          </div>
          <ManonStage portrait={portrait.src} />
          <Link href={"/pro/secretaire-telephonique" as AnyRoute} className="mn-more group">
            {t.more}
            <ArrowRight
              aria-hidden="true"
              className="size-4 transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
