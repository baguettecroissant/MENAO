import type { ReactNode } from "react";

export function Toggle({
  title,
  text,
  checked,
  onChange,
}: {
  title: ReactNode;
  text: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <strong className="text-[0.9375rem]">{title}</strong>
        <span className="text-[0.8125rem] leading-[1.45] text-label">{text}</span>
      </span>
      <Switch checked={checked} onChange={onChange} />
    </label>
  );
}

/** Interrupteur de la maquette (52 × 32, bleu quand il est activé). */
export function Switch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="h-8 w-[3.25rem] rounded-full bg-border-strong transition-colors peer-checked:bg-primary peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20"
      />
      <span
        aria-hidden="true"
        className="absolute top-[3px] left-[3px] size-[1.625rem] rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5 motion-reduce:transition-none"
      />
    </span>
  );
}
