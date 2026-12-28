/** Documents de l'entreprise dans « Mon entreprise » (lot 104, ADR 0447). */
import { daysUntil, documentsToRenew, expiryStatus, type MonitoredDocumentType } from "./expiry";
import { requiredDocumentTypes, type RequiredDocumentType } from "./onboarding";

/**
 * État d'un document : à jour, à renouveler (30 jours ou moins), expiré, renouvellement en
 * vérification, refusé, à déposer, ou Kbis remplacé par la vérification au registre (ADR 0217).
 */
export type CompanyDocumentState =
  "ok" | "renew" | "expired" | "inReview" | "refused" | "missing" | "registry";

export type CompanyDocumentLine = {
  type: RequiredDocumentType;
  state: CompanyDocumentState;
  /** Date de fin du document en cours (AAAA-MM-JJ), s'il en a une. */
  dateFin: string | null;
  daysLeft: number | null;
  /**
   * Remplacement déposé d'un document encore valable : en vérification, ou refusé (à redéposer) ;
   * null s'il n'y en a pas.
   */
  replacement: "en_attente" | "refuse" | null;
};

/**
 * Une ligne par document exigé (sans la décennale pour un artisan « non soumis », ADR 0116).
 * Le document validé fait foi ; un renouvellement déposé le fait passer « en vérification ».
 * Les documents archivés (« remplace ») ne comptent pas.
 */
export function companyDocumentLines(
  documents: readonly { type: string; status: string; date_fin: string | null }[],
  options: { decennaleExempt: boolean; registryVerified: boolean; today?: Date },
): CompanyDocumentLine[] {
  const today = options.today ?? new Date();
  return requiredDocumentTypes({ decennaleExempt: options.decennaleExempt }).map((type) => {
    const ofType = documents.filter((d) => d.type === type);
    const current = ofType.find((d) => d.status === "valide");
    const pending = ofType.some((d) => d.status === "en_attente");
    const refused = ofType.some((d) => d.status === "refuse");
    const line = (state: CompanyDocumentState): CompanyDocumentLine => ({
      type,
      state,
      dateFin: current?.date_fin ?? null,
      daysLeft: current?.date_fin ? daysUntil(current.date_fin, today) : null,
      replacement: !current ? null : pending ? "en_attente" : refused ? "refuse" : null,
    });
    if (current) {
      const expiry = expiryStatus(current.date_fin, today);
      if (expiry === "ok") return line("ok");
      if (pending) return line("inReview");
      return line(expiry === "expire" ? "expired" : "renew");
    }
    if (pending) return line("inReview");
    if (refused) return line("refused");
    if (type === "kbis" && options.registryVerified) return line("registry");
    return line("missing");
  });
}

/** Badge « Décennale et RC Pro à jour » : les deux validés, sans échéance proche. */
export function insuranceUpToDate(lines: readonly CompanyDocumentLine[]): boolean {
  return (["decennale", "rc_pro"] as const).every(
    (type) => lines.find((l) => l.type === type)?.state === "ok",
  );
}

/**
 * Pièce en règle : validée sans échéance proche, ou vérifiée au registre. Un remplacement refusé
 * attend un geste, même si la pièce en cours est encore valable.
 */
export function isDocumentInOrder(
  line: Pick<CompanyDocumentLine, "state" | "replacement">,
): boolean {
  return (line.state === "ok" || line.state === "registry") && line.replacement !== "refuse";
}

/** Prochaine pièce à renouveler parmi celles qui sont en règle (F-454, ADR 0616). */
export function nextDocumentExpiry(
  lines: readonly CompanyDocumentLine[],
): (CompanyDocumentLine & { dateFin: string }) | null {
  return lines.reduce<(CompanyDocumentLine & { dateFin: string }) | null>((next, line) => {
    const { dateFin } = line;
    if (!isDocumentInOrder(line) || dateFin === null) return next;
    return next && next.dateFin <= dateFin ? next : { ...line, dateFin };
  }, null);
}

export type CompanyCompliance = {
  lines: CompanyDocumentLine[];
  /** Badge « Décennale et RC Pro à jour ». */
  insured: boolean;
  /** Une seule alerte à la fois : le premier document surveillé qui arrive à échéance. */
  renewal: { type: MonitoredDocumentType; dateFin: string; daysLeft: number } | null;
};

/**
 * Dossier de « Mon entreprise » en une fois (appli, lot 105, ADR 0449) : les lignes des
 * documents, le badge des assurances et l'alerte d'échéance, mêmes règles que le site (ADR 0447).
 */
export function companyCompliance(
  documents: readonly { type: string; status: string; date_fin: string | null }[],
  options: { decennaleExempt: boolean; registryVerified: boolean; today?: Date },
): CompanyCompliance {
  const today = options.today ?? new Date();
  const lines = companyDocumentLines(documents, { ...options, today });
  const type = documentsToRenew(documents, today)[0];
  const doc = type
    ? documents.find((d) => d.type === type && d.status === "valide" && d.date_fin)
    : undefined;
  return {
    lines,
    insured: insuranceUpToDate(lines),
    renewal:
      type && doc?.date_fin
        ? { type, dateFin: doc.date_fin, daysLeft: daysUntil(doc.date_fin, today) }
        : null,
  };
}
