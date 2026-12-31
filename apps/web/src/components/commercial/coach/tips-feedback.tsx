"use client";

import { ThumbsUp } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { giveTipsFeedback } from "@/lib/commercial/coach-actions";
import { reachStatus } from "@/lib/reach-server";

const t = fr.commercialCoach.week;

/** « Utile » / « Pas pour moi » sous les conseils du lundi. */
export function TipsFeedback({ given }: { given: string | null }) {
  const [done, setDone] = useState(Boolean(given));
  const [pending, startTransition] = useTransition();
  if (done) return <p className="text-sm text-muted-foreground">{t.thanks}</p>;
  const send = (useful: boolean) =>
    startTransition(async () => {
      const result = await reachStatus(giveTipsFeedback(useful));
      if (result.status === "ok") setDone(true);
    });
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={() => send(true)}
        data-demo-block="save"
      >
        <ThumbsUp aria-hidden="true" className="size-4" />
        {t.useful}
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={() => send(false)}
        data-demo-block="save"
      >
        {t.notForMe}
      </Button>
    </div>
  );
}
