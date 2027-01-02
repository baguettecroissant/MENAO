"use client";

import type { TodoItem } from "@menao/core";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Chips } from "@/components/assistant/assistant-ui";
import { TodoObject, todoLine } from "@/components/pro/todo-list";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.agent.brief;

/** Ce qui est montré avant « Et 3 autres ». */
const SHOWN = 3;

export type BriefProps = {
  /** `null` une fois la discussion reprise : les demandes toutes prêtes s'effacent. */
  onAsk: ((text: string) => void) | null;
  onNavigate: () => void;
};

/** Le point du jour : bonjour, ce qui attend, et des demandes à toucher. */
export function BriefView({
  firstName,
  todo,
  base,
  ideas,
  onAsk,
  onNavigate,
}: BriefProps & {
  firstName: string | null;
  todo: readonly TodoItem[] | null;
  base: string;
  ideas: readonly string[];
}) {
  const rest = (todo?.length ?? 0) - SHOWN;
  return (
    <div className="animate-menao-fade-up flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <p className="font-display text-xl font-bold tracking-tight">{t.hello(firstName)}</p>
        <p className="text-[0.9375rem] text-muted-foreground">
          {todo ? (todo.length > 0 ? t.waiting(todo.length) : t.clear) : t.ask}
        </p>
      </div>
      {todo && todo.length > 0 && (
        <ul className="overflow-hidden rounded-[1.125rem] border border-border bg-surface">
          {todo.slice(0, SHOWN).map((item) => {
            const line = todoLine(item, base);
            return (
              <li key={line.key} className="border-b border-border last:border-b-0">
                <Link
                  href={line.href as AnyRoute}
                  onClick={onNavigate}
                  className={`group flex min-h-14 items-center gap-3 px-3.5 py-2.5 hover:bg-background ${focusRing}`}
                >
                  <TodoObject line={line} className="size-8" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[0.9375rem] font-semibold">{line.title}</span>
                    <span className="truncate text-sm text-muted-foreground">{line.detail}</span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-subtle-foreground"
                  />
                </Link>
              </li>
            );
          })}
          {rest > 0 && (
            <li>
              <Link
                href={`${base}/tableau-de-bord` as AnyRoute}
                onClick={onNavigate}
                className={`flex min-h-11 items-center px-3.5 text-sm font-semibold text-primary-strong hover:bg-background ${focusRing}`}
              >
                {t.more(rest)}
              </Link>
            </li>
          )}
        </ul>
      )}
      {onAsk && <Chips items={ideas} onPick={onAsk} />}
    </div>
  );
}
