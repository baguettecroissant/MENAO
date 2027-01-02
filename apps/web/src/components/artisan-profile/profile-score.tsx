import { MENAO_SCORE_PARTS, MENAO_SCORE_POINTS } from "@menao/core";
import type { CSSProperties } from "react";
import { TapeBar } from "@/components/objects/tape-gauge";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { ArtisanProfile } from "@/lib/project/artisans";
import type { AnyRoute } from "@/lib/route";
import { formatScorePoints } from "./menao-score";

const t = fr.search.profile;
const SCORE_ROWS = ["quality", "delays", "communication", "value_for_money"] as const;

function Row({ label, value, percent }: { label: string; value: string; percent: number }) {
  return (
    <div
      className="fp-row"
      style={{ "--fill": `${Math.min(100, percent).toFixed(2)}%` } as CSSProperties}
    >
      <dt className="text-label">{label}</dt>
      <dd className="font-semibold whitespace-nowrap">{value}</dd>
    </div>
  );
}

/** Score MENAO sur 100 (ADR 0155), au mètre ruban, puis les points de chaque critère. */
export function ScoreTape({ score }: { score: NonNullable<ArtisanProfile["menao_score"]> }) {
  return (
    <section aria-label={t.score} className="fp-score">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="text-lg font-bold">{t.score}</h3>
          <p className="font-display leading-none">
            <span className="text-[2.75rem] font-bold tracking-tight">
              {Math.round(score.score)}
            </span>{" "}
            <span className="text-base font-semibold text-label">{t.scoreOutOf}</span>
          </p>
        </div>
        <TapeBar percent={score.score} large />
      </div>
      <dl className="fp-rows">
        {MENAO_SCORE_PARTS.map((part) => {
          const max = MENAO_SCORE_POINTS[part];
          return (
            <Row
              key={part}
              label={t.scoreParts[part]}
              value={t.scorePoints(formatScorePoints(score[part]), max)}
              percent={(score[part] / max) * 100}
            />
          );
        })}
      </dl>
      <TextLink href={"/criteres-de-classement" as AnyRoute} className="justify-self-start">
        {t.scoreHow}
      </TextLink>
    </section>
  );
}

/** Note des clients (F-28) : note globale et nombre d'avis, puis une ligne par critère. */
export function ScoreBreakdown({ score }: { score: NonNullable<ArtisanProfile["score"]> }) {
  return (
    <div className="fp-score">
      <dl className="fp-rows">
        <div className="fp-global">
          <dt className="text-lg font-bold">{t.scoreGlobal}</dt>
          <dd className="font-display text-[2.75rem] leading-none font-bold tracking-tight">
            {fr.review.percent(score.global)}
          </dd>
        </div>
        {SCORE_ROWS.map((row) => (
          <Row
            key={row}
            label={t.scoreRows[row]}
            value={fr.review.percent(score[row])}
            percent={score[row]}
          />
        ))}
        {/* Propreté du chantier (point 109) : notée dans chaque avis, hors note globale (ADR 0091). */}
        {score.cleanliness != null && (
          <Row
            label={t.scoreCleanliness}
            value={fr.review.percent(score.cleanliness)}
            percent={score.cleanliness}
          />
        )}
      </dl>
      <p className="text-sm text-muted-foreground">{t.scoreBasis(score.review_count)}</p>
    </div>
  );
}
