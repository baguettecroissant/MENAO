import { Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { fr } from "@/i18n/fr";

/** Loupe de l'espace commercial (F-325, ADR 0511) : ouvre la recherche. */
export function SearchLink({
  className = "",
  floating = false,
}: {
  className?: string;
  /** Pastille posée sur la page, à côté de la cloche (téléphone, ADR 0428). */
  floating?: boolean;
}) {
  return (
    <Link
      href={"/commercial/recherche" as Route}
      aria-label={fr.commercialSearch.open}
      title={fr.commercialSearch.open}
      className={`flex size-11 shrink-0 items-center justify-center rounded-full ${floating ? "border border-border bg-surface/95 shadow-raised backdrop-blur" : "bg-surface shadow-card"} hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${className}`}
    >
      <Search aria-hidden="true" className="size-5" />
    </Link>
  );
}
