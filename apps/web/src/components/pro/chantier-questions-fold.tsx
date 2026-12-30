"use client";

import { frenchSpacing } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { MessageCircleQuestion } from "lucide-react";
import { useState } from "react";
import { useAssistant } from "@/components/pro/assistant";
import { Fold } from "@/components/pro/fold";
import { fr } from "@/i18n/fr";
import { chantierQuestionsKey, fetchChantierQuestions } from "@/lib/chantier/questions";
import { formatDay } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

const t = fr.chantierQuestion;

/** Ce que le client a demandé, et ce qui lui a été répondu (F-488). Absent sans question. */
export function ChantierQuestionsFold({ chantierId }: { chantierId: string }) {
  const [supabase] = useState(createClient);
  const { name } = useAssistant();
  const { data = [] } = useQuery({
    queryKey: chantierQuestionsKey(chantierId),
    queryFn: () => fetchChantierQuestions(supabase, chantierId),
  });
  if (data.length === 0) return null;
  const waiting = data.filter((q) => q.answer === null).length;
  return (
    <Fold
      icon={MessageCircleQuestion}
      title={t.fold}
      detail={[t.count(data.length), waiting > 0 && t.waiting(waiting)].filter(Boolean).join(" · ")}
      brief
    >
      <p className="text-sm text-muted-foreground">{t.foldNote(name)}</p>
      <ul className="flex flex-col divide-y divide-border">
        {data.map((q) => (
          <li key={q.id} className="flex flex-col gap-1 py-3.5 first:pt-0 last:pb-0">
            <p className="font-semibold text-pretty">{frenchSpacing(q.question)}</p>
            <p
              className={`text-[0.9375rem] leading-relaxed text-pretty ${q.answer ? "text-label" : "font-medium text-warning"}`}
            >
              {q.answer ? frenchSpacing(q.answer) : q.forwarded ? t.foldForwarded : t.foldUnknown}
            </p>
            <p className="text-sm text-muted-foreground">{formatDay(q.at)}</p>
          </li>
        ))}
      </ul>
    </Fold>
  );
}
