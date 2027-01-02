import { Search } from "lucide-react";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

/** Loupe de l'espace commercial (F-325, ADR 0511) : ouvre la recherche. */
export function SearchLink({
  className = "",
  plain = false,
}: {
  className?: string;
  /** Sans fond, à côté de la cloche et du compte (téléphone, F-462). */
  plain?: boolean;
}) {
  return (
    <Link
      href={"/commercial/recherche" as AnyRoute}
      aria-label={fr.commercialSearch.open}
      title={fr.commercialSearch.open}
      className={`flex size-11 shrink-0 items-center justify-center rounded-full ${plain ? "hover:bg-surface" : "bg-surface shadow-card hover:bg-primary-softer"} focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${className}`}
    >
      <Search aria-hidden="true" className={plain ? "size-[1.375rem]" : "size-5"} />
    </Link>
  );
}
