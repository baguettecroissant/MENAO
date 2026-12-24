import { Lock } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { SunnyWall } from "@/components/site-decors/wall/sunny-wall";
import { fr } from "@/i18n/fr";

/**
 * Cadre des pages ouvertes par un lien, sans compte (F-285, lot 113) : logo et « lien sécurisé ».
 * `wall` : sur un mur au soleil, pour y accrocher la date d'un rendez-vous (F-358).
 */
export function LinkShell({
  wall = false,
  children,
}: {
  wall?: boolean;
  children: React.ReactNode;
}) {
  const page = (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10">
      <div className="flex items-center justify-between gap-3">
        <Logo className="text-[1.25rem]" />
        <span
          className={`inline-flex items-center gap-1.5 text-xs ${wall ? "text-foreground/80" : "text-muted-foreground"}`}
        >
          <Lock aria-hidden="true" className="size-3.5" />
          {fr.quoteLink.secure}
        </span>
      </div>
      {children}
    </div>
  );
  return (
    <main className="app-nette min-h-dvh bg-background">
      {wall ? <SunnyWall className="min-h-dvh">{page}</SunnyWall> : page}
    </main>
  );
}
