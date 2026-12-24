import { EnamelPlate } from "@/components/objects/enamel-plate";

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
    <EnamelPlate
      key={`${number}${suffix ?? ""}`}
      text={number}
      suffix={suffix?.toLowerCase()}
      className={className}
    />
  );
}
