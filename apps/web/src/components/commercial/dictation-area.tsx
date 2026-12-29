"use client";

import { useRef, useState, type ComponentProps } from "react";
import { DictationButton } from "@/components/project/dictation-button";
import { inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";

const setNativeValue = (area: HTMLTextAreaElement, value: string) => {
  // Passe par le champ lui-même : vaut pour un champ lié à un état comme pour un champ de formulaire.
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(area, value);
  area.dispatchEvent(new Event("input", { bubbles: true }));
};

/**
 * Zone de texte des conseillers, avec son micro (F-468) : ce qui est dicté s'ajoute à la suite de
 * ce qui est déjà écrit, et reste à relire avant d'enregistrer ou d'envoyer.
 */
export function DictationArea({ className, ...props }: ComponentProps<"textarea">) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState<string | null>(null);

  function add(heard: string) {
    const field = area.current;
    if (!field) return;
    const before = field.value.trim();
    const next = before ? `${before} ${heard}` : heard;
    setNativeValue(field, field.maxLength > 0 ? next.slice(0, field.maxLength) : next);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative">
        <textarea
          ref={area}
          {...props}
          className={className ?? `${inputClasses} py-3 pb-14 leading-relaxed`}
        />
        <div data-demo-block="copilot" className="absolute right-2 bottom-3.5">
          <DictationButton
            look="field"
            labels={fr.commercialDictation}
            onText={add}
            onError={setError}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
