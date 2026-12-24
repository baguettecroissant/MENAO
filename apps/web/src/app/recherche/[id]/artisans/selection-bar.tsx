"use client";

import { MAX_ARTISANS_PER_REQUEST } from "@menao/core";
import { Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.search.selection;

/**
 * Barre d'envoi (F-11) : compte les artisans cochés dans le formulaire `formId` et bloque les
 * cases au-delà des places restantes (3 artisans au plus par projet, vérifié aussi en base). Un
 * chantier à plusieurs métiers (ADR 0170) a un groupe par métier : `key` vide pour le métier
 * principal (cases `artisan`), l'identifiant du lot sinon (cases `lot`, « <lot>.<artisan> »).
 * Demande directe (ADR 0198) : `hint` et `submitLabel` nomment l'artisan choisi.
 */
export function SelectionBar({
  formId,
  groups,
  hint,
  submitLabel,
}: {
  formId: string;
  groups: { key: string; slots: number }[];
  hint?: string;
  submitLabel?: string;
}) {
  const [count, setCount] = useState(0);
  const [full, setFull] = useState(false);
  const limits = JSON.stringify(groups);

  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    const max = new Map(
      (JSON.parse(limits) as typeof groups).map((g) => [
        g.key,
        Math.min(g.slots, MAX_ARTISANS_PER_REQUEST),
      ]),
    );
    // Les cases sont rattachées par l'attribut `form` (hors de l'arbre du formulaire) :
    // form.elements les inclut, et leurs événements remontent jusqu'au document.
    const boxes = () =>
      Array.from(form.elements).filter(
        (el): el is HTMLInputElement =>
          el instanceof HTMLInputElement &&
          el.type === "checkbox" &&
          (el.name === "artisan" || el.name === "lot"),
      );
    const groupOf = (box: HTMLInputElement) =>
      box.name === "lot" ? (box.value.split(".")[0] ?? "") : "";
    const update = () => {
      const checked = new Map<string, number>();
      // Même artisan coché pour deux métiers (P2-7) : une seule personne dans le bouton.
      const people = new Set<string>();
      for (const box of boxes()) {
        if (!box.checked) continue;
        checked.set(groupOf(box), (checked.get(groupOf(box)) ?? 0) + 1);
        people.add(box.name === "lot" ? (box.value.split(".")[1] ?? box.value) : box.value);
      }
      let reached = false;
      for (const box of boxes()) {
        const group = groupOf(box);
        const atMax = (checked.get(group) ?? 0) >= (max.get(group) ?? 0);
        box.disabled = !box.checked && atMax;
        if (atMax && max.has(group)) reached = true;
      }
      setCount(people.size);
      setFull(reached);
    };
    const onChange = (e: Event) => {
      if (e.target instanceof HTMLInputElement && e.target.form === form) update();
    };
    update();
    document.addEventListener("change", onChange);
    return () => document.removeEventListener("change", onChange);
  }, [formId, limits]);

  const several = groups.length > 1;
  return (
    <div className="rq-send sticky bottom-4 z-20 flex flex-col items-center justify-between gap-3 rounded-[1.125rem] border border-border bg-surface/95 p-4 shadow-[0_12px_32px_rgb(17_23_40/0.12)] backdrop-blur sm:flex-row sm:px-5">
      <p className="text-sm font-semibold text-foreground" aria-live="polite">
        {hint ?? (several ? (full ? t.limitLots : t.hintLots) : full ? t.limit : t.hint)}
      </p>
      <Button
        type="submit"
        form={formId}
        disabled={count === 0}
        block={false}
        className="w-full shrink-0 whitespace-nowrap sm:w-auto"
      >
        {submitLabel ?? t.submit(count)}
        <Send aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}
