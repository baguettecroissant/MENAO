import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";
import { AgentsStage } from "../../pro-landing/agents-stage";
import "./assistants.css";
import { SHOTS } from "./shots";

const t = fr.pro.landing.agents;

const shot = SHOTS.worker;

/**
 * « Assistants IA » devant une photo (F-348) : l'artisan travaille, dos à nous, et la carte de
 * l'assistant choisi se pose à côté de lui. Couleurs et place de la carte : assistants.css.
 */
export function Assistants({ id }: { id: string }) {
  return (
    <section
      aria-labelledby={id}
      data-head="ink"
      className="wa-scene relative isolate mt-24 overflow-clip lg:mt-40"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- photo déjà compressée (règle 13) */}
      <img
        src={shot.wide.src}
        alt=""
        loading="lazy"
        decoding="async"
        className="wa-wide absolute inset-0 -z-10 hidden size-full object-cover lg:block"
      />
      <div className="pl-grow wa-block relative mx-auto flex max-w-[80rem] flex-col px-5 pt-20 sm:px-10 lg:justify-center lg:py-24 3xl:max-w-[84rem]">
        <h2
          id={id}
          className="pl-rise text-[clamp(2.125rem,9vw,2.875rem)] leading-[1.04] font-bold tracking-[-0.035em] text-balance lg:max-w-[11.6em] lg:text-[clamp(2.75rem,4.3vw,4.25rem)]"
        >
          {frenchSpacing(t.title)}
        </h2>
        <div className="mt-9 lg:mt-7 lg:-ml-6 lg:w-[43%]">
          <AgentsStage />
        </div>
        <Link
          href={"/pro/formules#comparatif" as AnyRoute}
          className="wa-more group mt-7 inline-block self-start rounded-md font-semibold text-balance underline-offset-4 hover:underline focus-visible:ring-4 focus-visible:outline-none lg:mt-6"
        >
          {t.more}
          <ArrowRight
            aria-hidden="true"
            className="ml-2 inline size-4 transition-transform group-hover:translate-x-0.5"
          />
        </Link>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- photo déjà compressée (règle 13) */}
      <img
        src={shot.tall.src}
        alt=""
        width={shot.tall.width}
        height={shot.tall.height}
        loading="lazy"
        decoding="async"
        className="wa-tall relative -z-10 block h-auto w-full sm:mx-auto sm:max-w-[34rem] lg:hidden"
      />
    </section>
  );
}
