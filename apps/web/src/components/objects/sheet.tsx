import "./sheet.css";

export type SheetKind = "devis" | "facture" | "a_payer" | "avoir" | "pv" | "ticket" | "sans_piece";

/**
 * Petite feuille de papier d'une liste de documents (F-353) : les lignes d'un devis, le total d'une
 * facture, les cases d'un PV, le ticket d'une dépense, un cadre vide sans justificatif ; signée au
 * stylo bleu si le document l'est. Décor seul.
 */
export function MiniSheet({ kind, signed = false }: { kind?: SheetKind; signed?: boolean }) {
  return (
    <span aria-hidden="true" className="ms" data-kind={kind ?? "devis"}>
      <span className="ms-lines" />
      {signed && (
        <svg viewBox="0 0 40 18" className="ms-sign">
          <path d="M2 13c4-7 7-11 9-10 2.400 1.200-5 12-2.500 12.500C11 16 15 6 17.500 6.500c2 .4-2 7 .5 7.500 2.300.5 4-5 6-5 1.700 0 0 4 2 4.500 2.500.6 5-4.500 12-6.500" />
        </svg>
      )}
    </span>
  );
}
