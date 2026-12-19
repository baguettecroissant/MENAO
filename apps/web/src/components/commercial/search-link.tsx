import { Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { fr } from "@/i18n/fr";

/** Loupe de l'espace commercial (F-325, ADR 0511) : ouvre la recherche. */
export function SearchLink({ className = "" }: { className?: string }) {
  return (
    <Link
      href={"/commercial/recherche" as Route}
      aria-label={fr.commercialSearch.open}
      title={fr.commercialSearch.open}
      className={`flex size-11 shrink-0 items-center justify-center rounded-full bg-surface shadow-card hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${className}`}
    >
      <Search aria-hidden="true" className="size-5" />
    </Link>
  );
}
