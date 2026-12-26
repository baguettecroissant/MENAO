import { StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { TenderLine } from "@/lib/artisan/tenders";

const t = fr.pro.tenders.source;
const TONES = { devis: "success", bibliotheque: "primary", menao: "primary" } as const;

type Props = { line: TenderLine; unitPriceHtCents: number | null };

/** Source du prix proposé, tant que l'artisan le garde tel quel. */
const proposedBy = ({ line, unitPriceHtCents }: Props) =>
  line.price_source === "manuel" || unitPriceHtCents !== line.unit_price_ht_cents
    ? null
    : line.price_source;

/** D'où vient le prix d'un poste : anciens devis, bibliothèques, saisie, ou « à chiffrer ». */
export function TenderPriceBadge(props: Props) {
  if (props.unitPriceHtCents === null) {
    return <StatusBadge tone="warning">{t.none}</StatusBadge>;
  }
  const source = proposedBy(props);
  if (!source) return <StatusBadge tone="neutral">{t.manuel}</StatusBadge>;
  const { price_reference } = props.line;
  return (
    <span
      title={price_reference && source !== "menao" ? t.reference(price_reference) : undefined}
      className="whitespace-nowrap"
    >
      <StatusBadge tone={TONES[source]}>{t[source]}</StatusBadge>
    </span>
  );
}

/** Ouvrage MENAO dont vient le prix : l'artisan juge s'il répond bien au poste. */
export function TenderPriceWork(props: Props) {
  const { price_reference } = props.line;
  if (!price_reference || proposedBy(props) !== "menao") return null;
  return (
    <span className="mt-1 block max-w-2xl text-xs font-normal text-muted-foreground">
      {t.menaoWork(price_reference)}
    </span>
  );
}
