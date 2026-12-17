"use client";

import type { ReactNode } from "react";
import { logRequestCall } from "@/lib/artisan/chantier-actions";

/**
 * Lien « Appeler » d'une demande MENAO (lot 117, ADR 0501) : l'appel est tracé comme essai de
 * contact (règle « injoignable »), sans attendre ni bloquer l'appel.
 */
export function CallLink({
  requestId,
  phone,
  className,
  children,
}: {
  requestId: string | null;
  phone: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={`tel:${phone}`}
      className={className}
      onClick={() => {
        if (requestId) void logRequestCall(requestId).catch(() => undefined);
      }}
    >
      {children}
    </a>
  );
}
