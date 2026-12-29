"use client";

import { useSyncExternalStore } from "react";
import { PencilBox } from "@/components/objects/objects";
import { RichText } from "@/components/site/rich-text";
import { fr } from "@/i18n/fr";

const t = fr.commercialSpace.guide.check;
const EVENT = "menao-liste";

const keyOf = (name: string) => `menao-liste-${name}`;

function read(name: string): string {
  try {
    return localStorage.getItem(keyOf(name)) ?? "";
  } catch {
    return "";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * Liste à cocher du guide des commerciaux (F-464) : on la suit avec l'artisan, puis on repart de
 * zéro pour le suivant. Les coches restent sur l'appareil ; aucun nom n'y est écrit.
 */
export function CheckList({ name, items }: { name: string; items: readonly string[] }) {
  const saved = useSyncExternalStore(
    subscribe,
    () => read(name),
    () => "",
  );
  const done = new Set(saved.split(",").filter(Boolean).map(Number));
  const count = items.filter((_, i) => done.has(i)).length;
  const save = (next: Set<number>) => {
    try {
      localStorage.setItem(keyOf(name), [...next].join(","));
    } catch {
      // Navigation privée : la liste se lit, sans se cocher.
    }
    window.dispatchEvent(new Event(EVENT));
  };
  const next = items.findIndex((_, i) => !done.has(i));

  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-10 items-center justify-between gap-3 text-sm">
        <b role="status">{t.progress(count, items.length)}</b>
        {count > 0 && (
          <button
            type="button"
            onClick={() => save(new Set())}
            className="min-h-10 font-semibold text-primary-strong hover:underline"
          >
            {t.reset}
          </button>
        )}
      </div>
      <ul className="flex flex-col">
        {items.map((item, i) => (
          <li key={item} className="border-t border-border">
            <label className="flex cursor-pointer items-start gap-4 py-3.5 has-focus-visible:ring-4 has-focus-visible:ring-primary/20">
              <input
                type="checkbox"
                checked={done.has(i)}
                onChange={() => {
                  const copy = new Set(done);
                  if (!copy.delete(i)) copy.add(i);
                  save(copy);
                }}
                className="sr-only"
              />
              <PencilBox
                state={done.has(i) ? "fait" : i === next ? "next" : "todo"}
                className="mt-0.5 size-6"
              />
              <span className={`text-pretty ${done.has(i) ? "text-muted-foreground" : ""}`}>
                <RichText text={item} />
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
