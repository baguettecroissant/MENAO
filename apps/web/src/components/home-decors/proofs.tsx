import { ArrowUpRight } from "lucide-react";
import type { StaticImageData } from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { Headline } from "../pro-landing/headline";
import { Near } from "../pro-landing/near";

const t = fr.trust;
/** Chaque preuve mène à son explication (ADR 0264). */
const STAT_LINKS = [
  "/garanties#guarantees-checks",
  "/garanties#guarantees-payment",
  "/comment-ca-marche",
] as const;

/**
 * Les trois engagements (F-01), en chiffres géants taillés dans une matière du décor : elle glisse
 * dans les chiffres au défilement. Aucun chiffre inventé.
 * TODO(legal) : faire valider les formulations « 100 % », « 0 % » et « 72 h ».
 */
export function Proofs({ matters }: { matters: readonly StaticImageData[] }) {
  return (
    <section aria-labelledby="confiance" className="pt-16 lg:pt-28">
      <div className="mx-auto max-w-[80rem] px-5 sm:px-10 3xl:max-w-[100rem]">
        <Headline id="confiance" title={t.title} subtitle={t.subtitle} />
        <Near>
          <ul className="hp-list">
            {t.stats.map((stat, i) => (
              <li key={stat.label}>
                <Link
                  href={STAT_LINKS[i] as AnyRoute}
                  aria-label={fr.home.proofsMore(`${stat.value} ${stat.label}`)}
                  className="hp-row group"
                >
                  <span
                    className="hp-number"
                    style={{ "--matter": `url(${matters[i]!.src})` } as CSSProperties}
                  >
                    {stat.value}
                  </span>{" "}
                  <span className="hp-label">{stat.label}</span>
                  <span aria-hidden="true" className="hp-arrow">
                    <ArrowUpRight strokeWidth={2.25} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Near>
      </div>
    </section>
  );
}
