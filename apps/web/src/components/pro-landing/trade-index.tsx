import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { Headline } from "./headline";

const t = fr.pro.tradeLanding;

/** Un lien par métier vers sa page (ADR 0134), en grands mots au fil du texte (F-348). */
export function TradeIndex({ trades }: { trades: readonly { code: string; label: string }[] }) {
  return (
    <section aria-labelledby="pro-trades" className="pt-24 lg:pt-40">
      <div className="pl-grow mx-auto max-w-[80rem] px-5 sm:px-10">
        <Headline id="pro-trades" title={t.byTradeTitle} subtitle={t.byTradeSubtitle} />
        <ul className="mt-9 flex flex-wrap gap-x-[0.8em] gap-y-1 text-[1.75rem] leading-[1.35] lg:mt-14 lg:text-[clamp(2.25rem,3.35vw,3.25rem)] lg:leading-[1.28]">
          {trades.map((trade) => (
            <li key={trade.code} className="flex">
              <Link
                href={`/pro/${trade.code}` as AnyRoute}
                className="group rounded-lg bg-[linear-gradient(currentColor,currentColor)] bg-[length:0_0.06em] bg-[0_92%] bg-no-repeat font-display font-semibold tracking-[-0.03em] text-foreground transition-[background-size,color] duration-300 hover:bg-[length:100%_0.06em] hover:text-primary-strong focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
              >
                {trade.label}
                <ArrowUpRight
                  aria-hidden="true"
                  strokeWidth={2.6}
                  className="ml-[0.08em] inline size-[0.46em] -translate-y-[0.42em] text-primary transition-transform duration-300 group-hover:-translate-y-[0.54em] group-hover:translate-x-[0.12em]"
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
