"use client";

import { examplePlanChat, type PlanTrace } from "@menao/core";
import { useMemo } from "react";
import { PlanChat } from "@/components/pro/plan-chat";
import type { PlanFileLink } from "@/components/pro/plan-viewer";
import { useTenderPlace } from "@/components/pro/tender-place";

const NO_QUOTA = { used: 0, limit: Number.MAX_SAFE_INTEGER };

/** Chat du dossier d'exemple (F-420) : les réponses suivent les changements déjà appliqués. */
export function ExamplePlanChat({
  tenderId,
  files,
  traces,
}: {
  tenderId: string;
  files: PlanFileLink[];
  traces: PlanTrace[];
}) {
  const { choices } = useTenderPlace();
  const script = useMemo(() => examplePlanChat(choices), [choices]);
  return (
    <PlanChat
      tenderId={tenderId}
      initialMessages={[]}
      quota={NO_QUOTA}
      files={files}
      traces={traces}
      lots={[]}
      fromPlans
      trades={[]}
      script={script}
    />
  );
}
