import { CHARTER_SECTIONS } from "@menao/core";
import Link from "next/link";
import {
  charterSheet,
  CharterHero,
  CheerSection,
  EngagementBlock,
  PromisesSection,
  RuleRow,
  SectionExtras,
  SectionHeader,
  ValidatedTag,
} from "@/components/pro/charter/charter-parts";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.onboarding.charter;

/** Charte signée, en lecture seule : toutes les règles validées. */
export function SignedCharter({ backHref }: { backHref: string }) {
  return (
    <div className="flex flex-col gap-5">
      <Link
        href={backHref as AnyRoute}
        className="self-start text-sm font-bold text-primary-strong hover:underline"
      >
        ← {t.back}
      </Link>
      <CharterHero />
      {CHARTER_SECTIONS.map((section, si) => (
        <section key={section.id} aria-labelledby={`h-${section.id}`} className={charterSheet}>
          <SectionHeader section={section} index={si} state={<ValidatedTag />} />
          <SectionExtras section={section} />
          <ul className="mt-5 flex flex-col">
            {section.rules.map((rule, ri) => (
              <RuleRow key={rule.title} code={`R${si + 1}.${ri + 1}`} rank={ri} {...rule} checked />
            ))}
          </ul>
        </section>
      ))}
      <PromisesSection index={CHARTER_SECTIONS.length + 1} />
      <EngagementBlock />
      <CheerSection />
    </div>
  );
}
