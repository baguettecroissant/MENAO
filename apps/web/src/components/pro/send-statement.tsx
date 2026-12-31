import type { Ref } from "react";
import { FieldError } from "@/components/ui";

/**
 * Case de l'article 12.3 du contrat (F-382), avant chaque envoi d'un devis ou d'un avenant (F-504) :
 * jamais cochée d'avance.
 */
export function SendStatement({
  text,
  checked,
  onChange,
  error,
  ref,
}: {
  text: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-card border border-border bg-surface p-5 text-[0.9375rem] leading-relaxed shadow-card has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20">
      <input
        ref={ref}
        type="checkbox"
        name="verified"
        checked={checked}
        onChange={(e) => onChange(e.currentTarget.checked)}
        className="mt-0.5 size-5 shrink-0 accent-primary"
      />
      <span className="flex flex-col gap-1">
        {text}
        {error && <FieldError>{error}</FieldError>}
      </span>
    </label>
  );
}
