import { ArrowLeft, MapPin } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";

/**
 * En-tête d'un chantier du particulier (F-461) : la photo à côté, jamais sous le texte, puis le
 * titre, l'adresse et l'avancement dans la même carte.
 */
export function ChantierHead({
  chips,
  title,
  address,
  photo,
  children,
}: {
  chips: ReactNode;
  title: string;
  address: string | null;
  /** Dernière photo du chantier, sinon la scène du métier. */
  photo: string | null;
  /** Mètre ruban de l'avancement. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <Link
        href="/mon-espace"
        className="inline-flex items-center gap-1 self-start rounded-md text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {fr.clientSpace.nav.home}
      </Link>
      <header className="flex flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card sm:flex-row">
        {photo && (
          <span className="relative h-36 shrink-0 sm:h-auto sm:w-56 xl:w-80">
            {/* eslint-disable-next-line @next/next/no-img-element -- URL signée ou photo précompressée (spec §4.4) */}
            <img
              src={photo}
              alt=""
              className="absolute inset-0 size-full object-cover sm:object-[82%_50%]"
            />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-5 p-5 sm:gap-6 sm:p-6 xl:px-8 xl:py-7">
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">{chips}</div>
            <h1 className="text-[1.75rem] leading-[1.08] text-balance sm:text-[2.25rem]">
              {title}
            </h1>
            {address && (
              <p className="flex items-center gap-1.5 text-[0.9375rem] text-label">
                <MapPin aria-hidden="true" className="size-4 shrink-0 text-ink" />
                {address}
              </p>
            )}
          </div>
          {children}
        </div>
      </header>
    </div>
  );
}
