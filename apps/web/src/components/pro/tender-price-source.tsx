import { ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { TenderLine } from "@/lib/artisan/tenders";
import { FindPrice } from "./tender-price-finder";

const t = fr.pro.tenders.source;
const TONES = { devis: "success", bibliotheque: "primary", menao: "primary" } as const;

type Props = { line: TenderLine; unitPriceHtCents: number | null };

/** Source du prix proposé, tant que l'artisan le garde tel quel. */
const proposedBy = ({ line, unitPriceHtCents }: Props) =>
  line.price_source === "manuel" ||
  unitPriceHtCents === null ||
  unitPriceHtCents !== line.unit_price_ht_cents
    ? null
    : line.price_source;

/** D'où vient le prix proposé d'un poste ; la case vide dit déjà « À chiffrer ». */
export function TenderPriceBadge(props: Props) {
  const source = proposedBy(props);
  // Prix de l'artisan : rien à signaler. Ouvrage MENAO : écrit sur la ligne du dessous.
  if (!source || (source === "menao" && props.line.price_reference)) return null;
  const { price_reference } = props.line;
  return (
    <span
      title={price_reference ? t.reference(price_reference) : undefined}
      className="whitespace-nowrap"
    >
      <StatusBadge tone={TONES[source]}>{t[source]}</StatusBadge>
    </span>
  );
}

/**
 * D'où viennent la quantité et le prix, sur une seule ligne qui s'ouvre : l'artisan juge si
 * l'ouvrage repris répond bien au poste, sans que chaque poste prenne trois lignes.
 */
export function TenderLineDetail({
  quantity,
  onFind,
  ...props
}: Props & {
  quantity: boolean;
  /** L'ouvrage repris ne convient pas : en choisir un autre (F-400). */
  onFind?: ((post: TenderLine) => void) | undefined;
}) {
  const { price_reference, quantity_detail } = props.line;
  const work = proposedBy(props) === "menao" ? price_reference : null;
  const measured = quantity ? quantity_detail : null;
  if (!work && !measured) return null;
  return (
    // Largeur ignorée par le tableau : le texte se coupe au lieu de pousser les prix hors de l'écran.
    <details className="group/detail mt-1 min-w-40 max-w-2xl flex-1 text-xs text-muted-foreground [contain:inline-size]">
      <summary className="flex cursor-pointer list-none items-center gap-1 py-0.5 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden="true"
          className="size-3.5 shrink-0 text-primary-strong transition-transform group-open/detail:rotate-90"
        />
        <span className="min-w-0 truncate group-open/detail:whitespace-normal">
          {work ? (
            <>
              <span className="font-semibold text-primary-strong">{t.menao}</span> · {work}
            </>
          ) : (
            t.quantity
          )}
        </span>
      </summary>
      <div className="mt-1 flex flex-col gap-1 pl-[1.125rem] leading-relaxed">
        {work && <p>{t.menaoWork(work)}</p>}
        {work && onFind && (
          <span>
            <FindPrice post={props.line} label={fr.pro.tenders.finder.other} onOpen={onFind} />
          </span>
        )}
        {measured && <p>{t.measured(measured)}</p>}
      </div>
    </details>
  );
}
