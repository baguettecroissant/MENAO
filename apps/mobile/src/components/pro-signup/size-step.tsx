import type { SignupJobRange } from "@menao/core";
import { JobRangeCard } from "@/components/pro/job-range-card";
import { fr } from "@/i18n/fr";
import { OPEN_RANGE } from "@/lib/job-range";
import { StepTitle } from "./signup-parts";

const t = fr.proSignup.size;

/**
 * Étape « taille de chantiers » (F-473), juste après les métiers : la fourchette de l'artisan, tous
 * les chantiers au départ. Elle se change ensuite dans « Métiers ».
 */
export function SizeStep({
  range,
  onChange,
}: {
  range: SignupJobRange | null;
  onChange: (range: SignupJobRange) => void;
}) {
  return (
    <>
      <StepTitle title={t.title} lead={t.lead} />
      <JobRangeCard bare range={range ?? OPEN_RANGE} onChange={onChange} />
    </>
  );
}
