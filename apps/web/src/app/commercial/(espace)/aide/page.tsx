import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/app/(site)/contact/contact-form";
import { RealObject, type ObjectName } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { getCommercialSpace } from "@/lib/commercial/space";
import type { AnyRoute } from "@/lib/route";

const t = fr.commercialField.tools.help;
const items = fr.commercialField.tools.items;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

const SHORTCUTS: readonly [keyof typeof items, string, ObjectName][] = [
  ["guide", "/commercial/guide", "carnet"],
  ["objection", "/commercial/objection", "micro"],
  ["billing", "/commercial/facturation", "plume"],
];

/**
 * « Aide et support » de l'espace commercial (F-324, ADR 0510) : le conseiller reste dans son
 * espace (menu et barre gardés) ; raccourcis vers ses outils, puis le formulaire de contact, son
 * adresse déjà remplie. Le message arrive à l'équipe comme depuis la page Contact.
 */
export default async function CommercialHelpPage() {
  const space = await getCommercialSpace("/commercial/aide");
  // Salarié (ADR 0645) : rien à facturer.
  const shortcuts = space.employee ? SHORTCUTS.filter(([key]) => key !== "billing") : SHORTCUTS;
  return (
    <main className="bg-background">
      <div className="mx-auto grid w-full max-w-3xl grid-cols-1 items-start gap-6 px-4 py-6 sm:px-6 sm:py-10 xl:max-w-app xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] xl:gap-x-10 xl:px-10">
        <div className="flex flex-col gap-2 xl:col-span-2">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="text-[0.9375rem] text-label">{t.intro}</p>
        </div>

        <section aria-labelledby="aide-raccourcis" className="flex flex-col gap-2.5">
          <h2
            id="aide-raccourcis"
            className="text-[0.75rem] font-bold tracking-[0.08em] text-label uppercase"
          >
            {t.shortcutsTitle}
          </h2>
          <ul className="overflow-hidden rounded-card bg-surface shadow-card">
            {shortcuts.map(([key, href, object]) => (
              <li key={key} className="border-t border-border first:border-t-0">
                <Link
                  href={href as AnyRoute}
                  className="group flex items-center gap-4 px-4 py-3.5 hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none focus-visible:ring-inset"
                >
                  <RealObject name={object} className="size-12" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[0.9375rem] font-semibold">{items[key].title}</span>
                    <span className="text-[0.8125rem] text-muted-foreground">
                      {items[key].hint}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="aide-formulaire"
          className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-card sm:p-7"
        >
          <div className="flex items-center gap-4">
            <RealObject name="lettre" className="size-16" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 id="aide-formulaire" className="font-display text-xl font-bold tracking-tight">
                {t.formTitle}
              </h2>
              <p className="text-sm text-label">
                {frenchSpacing(space.employee ? t.formHintEmployee : t.formHint)}
              </p>
            </div>
          </div>
          <ContactForm defaultEmail={space.email} />
        </section>
      </div>
    </main>
  );
}
