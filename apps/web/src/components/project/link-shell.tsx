import { Lock } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { fr } from "@/i18n/fr";

/** Cadre des pages du lien du devis, sans compte (F-285, lot 113) : logo et « lien sécurisé ». */
export function LinkShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="app-nette min-h-dvh bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10">
        <div className="flex items-center justify-between gap-3">
          <Logo className="[&>span:last-child]:text-[1.25rem]" />
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock aria-hidden="true" className="size-3.5" />
            {fr.quoteLink.secure}
          </span>
        </div>
        {children}
      </div>
    </main>
  );
}
