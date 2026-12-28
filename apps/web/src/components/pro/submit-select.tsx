"use client";

import { ChevronDown } from "lucide-react";

/**
 * Filtre d'une liste dans son formulaire de recherche (F-454) : une liste déroulante qui relance la
 * recherche dès qu'on choisit, à la place d'une rangée d'onglets.
 */
export function SubmitSelect({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <span className="relative shrink-0">
      <select
        key={value}
        name={name}
        aria-label={label}
        defaultValue={value}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="h-12 appearance-none rounded-pill border border-border bg-surface pr-10 pl-5 text-base font-semibold text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:text-[0.9375rem]"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}
