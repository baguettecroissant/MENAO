"use client";

import { DEFAULT_JOB_RANGE, type SignupJobRange } from "@menao/core";
import { ArrowRight } from "lucide-react";
import { JobRangeControl } from "@/components/pro/job-range-slider";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { StepFooter, StepTitle } from "./signup-ui";

const t = fr.pro.signUp;

/**
 * Étape « taille de chantiers » (F-473), juste après les métiers : la fourchette de l'artisan, tous
 * les chantiers au départ. Elle se change ensuite dans « Métiers et spécialités ».
 */
export function SizeStep({
  range,
  onChange,
  onNext,
}: {
  range: SignupJobRange | null;
  onChange: (range: SignupJobRange) => void;
  onNext: () => void;
}) {
  return (
    <>
      <StepTitle title={t.size.title} lead={t.size.lead} />
      <div className="su-range">
        <JobRangeControl bare range={range ?? DEFAULT_JOB_RANGE} onChange={onChange} />
      </div>
      <StepFooter>
        <Button
          size="lg"
          onClick={() => {
            // Laissée telle quelle : tous les chantiers, et l'étape est faite.
            if (!range) onChange({ ...DEFAULT_JOB_RANGE });
            onNext();
          }}
        >
          {t.continue}
          <ArrowRight aria-hidden="true" className="size-5" />
        </Button>
      </StepFooter>
    </>
  );
}
