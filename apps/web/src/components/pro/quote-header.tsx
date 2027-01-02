import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.quote;
const st = fr.pro.sheet;

type QuoteStep = "lignes" | "apercu" | "envoi";

export type QuoteHeaderProps = {
  backHref: string;
  /** Retour écrit en toutes lettres ; par défaut « Chantier de Marc Bertin ». */
  backLabel?: string;
  chantierTitle: string;
  step?: QuoteStep;
  /** Pour les liens entre étapes (aperçu, envoi). */
  chantierId?: string;
  client?: string | null;
  place?: string | null;
  /** Largeur de l'éditeur, sur deux colonnes. */
  wide?: boolean;
  /** « Enregistré » : à la suite du client, en haut à droite sur téléphone. */
  status?: ReactNode;
};

/**
 * En-tête des écrans du devis (F-454, ADR 0616) : retour, titre du chantier, client et ville, état
 * de l'enregistrement, et les étapes 1 Lignes · 2 Aperçu · 3 Envoi (liens vers les étapes déjà
 * ouvertes).
 */
export function QuoteHeader({
  backHref,
  backLabel,
  chantierTitle,
  step = "lignes",
  chantierId,
  client = null,
  place = null,
  wide = false,
  status,
}: QuoteHeaderProps) {
  // « 06300 Nice » : la ville suffit ici, l'adresse entière est sur le chantier.
  const city = place?.replace(/^\d{5}\s+/, "");
  const who = [client, city].filter(Boolean).join(", ");
  return (
    <header
      className={`mx-auto grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 pt-5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-0 sm:px-6 sm:pt-8 ${
        wide ? "max-w-app lg:px-10" : "max-w-3xl"
      }`}
    >
      <Link
        href={backHref as AnyRoute}
        className="-ml-1 inline-flex min-h-11 min-w-0 items-center gap-2 self-start justify-self-start rounded-md px-1 font-semibold hover:text-primary-strong focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:col-span-3 sm:mb-1"
      >
        <ArrowLeft aria-hidden="true" className="size-5 shrink-0" />
        {backLabel ?? (
          <span className="truncate">
            {t.back}
            {client && <span className="max-sm:sr-only">{t.backOf(client)}</span>}
          </span>
        )}
      </Link>
      <h1 className="col-span-2 mt-1 text-[1.6875rem] leading-[1.12] text-balance max-sm:row-start-2 sm:mt-0 sm:pr-6 sm:text-[2.125rem]">
        {chantierTitle}
      </h1>
      {who && (
        <p className="mt-1 text-muted-foreground max-sm:col-span-2 max-sm:row-start-3 sm:row-start-3">
          {who}
        </p>
      )}
      {status && (
        <div
          className={`text-[0.9375rem] max-sm:col-start-2 max-sm:row-start-1 sm:row-start-3 sm:mt-1 sm:text-base ${
            who
              ? "sm:col-start-2 sm:before:mx-1.5 sm:before:text-muted-foreground sm:before:content-['·']"
              : ""
          }`}
        >
          {status}
        </div>
      )}
      <div className="mt-4 max-sm:col-span-2 sm:col-start-3 sm:row-span-2 sm:row-start-2 sm:mt-0">
        <QuoteSteps step={step} chantierId={chantierId} editorHref={backHref} />
      </div>
    </header>
  );
}

/** Étapes du devis : la courante en pastille bleu nuit, les autres en lien quand c'est possible. */
function QuoteSteps({
  step,
  chantierId,
  editorHref,
}: {
  step: QuoteStep;
  chantierId?: string;
  editorHref: string;
}) {
  const steps: { key: QuoteStep; label: string; href: string | null }[] = [
    { key: "lignes", label: st.steps.lignes, href: step === "lignes" ? null : editorHref },
    {
      key: "apercu",
      label: st.steps.apercu,
      href: chantierId && step === "envoi" ? `/pro/chantiers/${chantierId}/devis/apercu` : null,
    },
    { key: "envoi", label: st.steps.envoi, href: null },
  ];
  const current = steps.findIndex((s) => s.key === step);
  return (
    <nav aria-label={t.tabs.label} className="flex items-center gap-2.5">
      {steps.map((s, i) => {
        const body = (
          <>
            <span
              aria-hidden="true"
              className={`flex size-6.5 shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-bold ${
                i === current ? "bg-ink text-surface" : "bg-ink/10 text-label"
              }`}
            >
              {i + 1}
            </span>
            {s.label}
          </>
        );
        const cls = `inline-flex min-h-9 items-center gap-2 text-[0.9375rem] font-semibold whitespace-nowrap ${
          i === current ? "text-ink" : "text-muted-foreground"
        }`;
        return (
          <span key={s.key} className="flex items-center gap-2.5">
            {i > 0 && (
              <span aria-hidden="true" className="h-0.5 w-4.5 rounded-full bg-ink/15 sm:w-7" />
            )}
            {s.href ? (
              <Link href={s.href as AnyRoute} className={`${cls} hover:text-foreground`}>
                {body}
              </Link>
            ) : (
              <span aria-current={i === current ? "step" : undefined} className={cls}>
                {body}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
