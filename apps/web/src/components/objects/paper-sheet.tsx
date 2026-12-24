import type { ReactNode } from "react";
import "./paper-sheet.css";

/**
 * Une feuille de papier tenue par un trombone (F-353) : le devis en entier, son rappel au moment de
 * signer. `stamp` : mot du tampon posé dessus une fois le document signé (décor, le statut est écrit
 * ailleurs).
 */
export function PaperSheet({
  as: Tag = "div",
  stamp = null,
  className = "",
  children,
}: {
  as?: "div" | "figure" | "section";
  stamp?: string | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag className={`ps ${className}`}>
      <span aria-hidden="true" className="ps-clip" />
      {children}
      {stamp && <span aria-hidden="true" data-stamp={stamp} className="ps-stamp" />}
    </Tag>
  );
}
