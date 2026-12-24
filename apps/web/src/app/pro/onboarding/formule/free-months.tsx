import { Check } from "lucide-react";
import { fr } from "@/i18n/fr";

const t = fr.pro.onboarding.plans.free;

/**
 * « 2 mois gratuits. 0 € prélevé. » (F-336, ADR 0519, maquette du lot 125) : l'artisan voit d'abord
 * qu'il ne paie rien et n'est engagé à rien pendant 2 mois, puis quand son engagement commence. Même
 * encadré au choix de la formule et au-dessus du formulaire de Stripe.
 */
export function FreeMonthsBanner({
  opening,
}: {
  /** Date d'ouverture de MENAO en toutes lettres, tant qu'elle est à venir ; null ensuite. */
  opening: string | null;
}) {
  return (
    <section
      aria-labelledby="deux-mois"
      className="ob-coupon flex flex-col gap-3 rounded-3xl bg-success bg-linear-to-br from-black/20 to-transparent p-5 text-white shadow-card sm:gap-4 sm:p-7"
    >
      <div className="flex flex-col gap-1.5">
        <h2
          id="deux-mois"
          className="font-display text-[1.625rem] leading-[1.05] font-bold tracking-tight sm:text-[2.125rem]"
        >
          {t.title}
        </h2>
        <p className="text-sm sm:text-[0.96875rem]">{opening ? t.fromOpening(opening) : t.from}</p>
      </div>
      <ul className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-x-9">
        {t.points.map(([strong, detail]) => (
          <li key={strong} className="flex items-center gap-2.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white text-success">
              <Check aria-hidden="true" className="size-3.5" strokeWidth={3.2} />
            </span>
            <span className="text-sm leading-snug sm:flex sm:flex-col">
              <b className="sm:text-[0.96875rem]">{strong}</b> <span>{detail}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="border-t border-white/30 pt-3 text-[0.8125rem] sm:text-sm">{t.then}</p>
    </section>
  );
}

/** Les trois temps : formule et moyen de paiement, contrat, puis IBAN ou carte. */
export function CheckoutSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="ob-on flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      {t.steps.map((label, i) => {
        const done = i + 1 < current;
        const active = i + 1 === current;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className="flex items-center gap-2"
          >
            {i > 0 && (
              <span aria-hidden="true" className="mr-1 hidden h-px w-8 bg-border-strong sm:block" />
            )}
            <span
              aria-hidden="true"
              className={`flex size-6 items-center justify-center rounded-full text-xs font-bold ${
                done
                  ? "bg-success text-white"
                  : active
                    ? "bg-primary text-primary-foreground"
                    : "bg-border text-label"
              }`}
            >
              {done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className={active ? "font-bold" : "text-label"}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
