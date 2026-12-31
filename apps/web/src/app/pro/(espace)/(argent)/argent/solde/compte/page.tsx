import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { requireTeamPermission } from "@/lib/artisan/space";
import { BankEmbedded } from "./bank-embedded";

const t = fr.proLive.balance.iban;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Compte bancaire des virements (F-498, ADR 0658), changé dans le bloc de Stripe : MENAO ne voit
 * jamais l'IBAN saisi. Toujours chargée en entier : ses en-têtes autorisent Stripe (next.config).
 */
export default async function BankAccountPage() {
  const { teamPosition } = await requireTeamPermission("money");
  if (teamPosition !== "patron") redirect("/pro/argent");
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-6 pb-10 sm:px-6 sm:pt-8">
        <div className="flex flex-col gap-1">
          {/* Lien simple : en quittant la page, le site reprend ses en-têtes habituels. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/pro/argent/solde"
            className={`inline-flex min-h-touch items-center gap-1.5 self-start rounded-chip text-[0.9375rem] font-semibold hover:text-ink ${focusRing}`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t.back}
          </a>
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="mt-2 text-pretty text-muted-foreground">{t.lead}</p>
        </div>
        <div className="rounded-card border border-border bg-surface p-4 shadow-card sm:p-6">
          <BankEmbedded />
        </div>
      </div>
    </main>
  );
}
