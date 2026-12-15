/**
 * Statuts du chantier où un avenant est possible (F-295, ADR 0488), sans aucun import : ce module
 * est aussi chargé par les Edge Functions (Deno, imports avec extension). Repris et vérifié contre
 * ChantierStatus dans amendment.ts.
 */
export const AMENDMENT_OPEN_STATUSES = [
  "devis_signe",
  "acompte_paye",
  "planifie",
  "en_cours",
  "travaux_termines",
] as const;

/** Avenant possible entre la signature du devis et la réception des travaux. */
export const canAmend = (status: string) =>
  (AMENDMENT_OPEN_STATUSES as readonly string[]).includes(status);
