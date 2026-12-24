import type { ReactNode } from "react";
import "./enamel-plate.css";

/** Plaque émaillée bleue, vissée comme sur les façades. Décor : le nom est écrit à côté. */
export function EnamelPlate({
  text,
  suffix,
  className = "",
}: {
  text: string;
  suffix?: ReactNode;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-long={text.length > 2 && !/^\d+$/.test(text) ? "" : undefined}
      className={`ep ${className}`}
    >
      <span>
        {text}
        {suffix && <small>{suffix}</small>}
      </span>
    </span>
  );
}
