import "./visiting-card.css";

export type CardDraft = {
  company: string;
  name: string;
  trade: string;
  phone: string;
  email: string;
  city: string;
};

/**
 * La carte de visite de l'artisan invité (F-353) : elle se remplit pendant qu'on écrit ses
 * coordonnées ; un trait de crayon tient la place de ce qui manque. Décor seul.
 */
export function VisitingCard({ draft, className = "" }: { draft: CardDraft; className?: string }) {
  const line = (value: string, size: string) => (
    <span data-blank={value ? undefined : size}>{value}</span>
  );
  return (
    <div aria-hidden="true" className={`vc ${className}`}>
      <span className="vc-under" />
      <span className="vc-under" />
      <div className="vc-card">
        <p className="vc-company">{line(draft.company, "l")}</p>
        <p className="vc-trade">{line(draft.trade, "m")}</p>
        <div className="vc-foot">
          <p className="vc-name">{line(draft.name, "m")}</p>
          <p>{line(draft.phone, "s")}</p>
          <p>{line(draft.email, "m")}</p>
          <p>{line(draft.city, "s")}</p>
        </div>
      </div>
    </div>
  );
}
