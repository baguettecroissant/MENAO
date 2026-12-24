import "./house-number.css";

/** Plaque émaillée au numéro de la rue, comme sur les façades (F-353) ; rien sans numéro. */
export function HouseNumber({
  address,
  className = "",
}: {
  address: string | null;
  className?: string;
}) {
  const [, number, suffix] =
    /^\s*(\d{1,4})\s*(bis|ter|quater|[a-d](?=[\s,]|$))?(?=[\s,]|$)/i.exec(address ?? "") ?? [];
  if (!number) return null;
  return (
    <span aria-hidden="true" className={`hn ${className}`}>
      <span key={`${number}${suffix ?? ""}`}>
        {number}
        {suffix && <small>{suffix.toLowerCase()}</small>}
      </span>
    </span>
  );
}
