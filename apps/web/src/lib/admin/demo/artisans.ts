import {
  MONITORED_DOCUMENT_TYPES,
  expiryWatchLimit,
  parisToday,
  spotCheckPeriod,
  spotCheckTarget,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import {
  ARTISAN_FILE_STATUSES,
  artisanFileFilter,
  type ArtisanFileStatus,
} from "../artisan-file-statuses";
import { parsePage } from "../follow-up";
import { PAGE_SIZE } from "../page-size";
import { demoCalls } from "./artisans-appels";
import {
  demoCertifications,
  demoDocStates,
  demoDocuments,
  demoDossiers,
  demoReviewerName,
  demoSpotChecks,
  type DemoDossier,
} from "./artisans-dossiers";
import { demoFiche } from "./artisans-fiche";
import type { AdminDemoViews } from "./types";
import { demoTradeLabel } from "./world";

/**
 * Vues de démonstration du groupe « artisans » de l'administration (ADR 0423) : dossiers par
 * statut, inscriptions en cours, fiche d'un artisan et rubrique « Conformité ». Tout vient des
 * mêmes dossiers fictifs (`artisans-dossiers.ts`) : les compteurs sont ceux des lignes.
 */

const docT = fr.pro.onboarding.documents;
const watchT = fr.admin.watch;
const monitored: readonly string[] = MONITORED_DOCUMENT_TYPES;

/** Nombre de dossiers par statut (onglets) et d'inscriptions en cours. */
function fileCounts(dossiers: readonly DemoDossier[]) {
  const byStatus: Partial<Record<ArtisanFileStatus, number>> = {};
  for (const status of ARTISAN_FILE_STATUSES) {
    byStatus[status] = dossiers.filter((d) => d.status === status).length;
  }
  return {
    byStatus,
    stalled: dossiers.filter((d) => d.stalled).length,
    software: { accounts: 0, waiting: 0 },
  };
}

type ComplianceRow = {
  key: string;
  artisanId: string;
  artisan: string;
  label: string;
  dateFin: string | null;
};

/** Renouvellements : documents en attente déposés par des artisans validés ou suspendus. */
function renewalRows(dossiers: readonly DemoDossier[]): ComplianceRow[] {
  return dossiers
    .filter((d) => d.status === "valide" || d.status === "suspendu")
    .flatMap((d) =>
      demoDocuments(d)
        .filter((doc) => doc.status === "en_attente")
        .map((doc) => ({
          created: doc.created_at,
          row: {
            key: doc.id,
            artisanId: d.a.id,
            artisan: d.a.name,
            label: docT.types[doc.type],
            dateFin: doc.date_fin,
          },
        })),
    )
    .sort((x, y) => x.created.localeCompare(y.created))
    .map(({ row }) => row);
}

/** Échéances : documents validés et certifications qui finissent sous 30 jours, ou déjà expirés. */
function expiringRows(dossiers: readonly DemoDossier[]): ComplianceRow[] {
  const limit = expiryWatchLimit();
  return dossiers
    .filter((d) => d.status === "valide" || d.status === "suspendu")
    .flatMap((d): ComplianceRow[] => [
      ...demoDocuments(d)
        .filter(
          (doc) =>
            doc.status === "valide" &&
            monitored.includes(doc.type) &&
            doc.date_fin !== null &&
            doc.date_fin <= limit,
        )
        .map((doc) => ({
          key: doc.id,
          artisanId: d.a.id,
          artisan: d.a.name,
          label: docT.types[doc.type],
          dateFin: doc.date_fin,
        })),
      ...demoCertifications(d)
        .filter((c) => c.date_fin <= limit)
        .map((c) => ({
          key: c.id,
          artisanId: d.a.id,
          artisan: d.a.name,
          label: watchT.certification(fr.certificationTypes[c.type]),
          dateFin: c.date_fin,
        })),
    ])
    .sort((x, y) => (x.dateFin ?? "").localeCompare(y.dateFin ?? ""));
}

/** Chiffres de la rubrique « Conformité », comptés sur les lignes de ses trois onglets. */
function complianceCounts(dossiers: readonly DemoDossier[]) {
  const today = parisToday();
  const period = spotCheckPeriod(today);
  const expiring = expiringRows(dossiers);
  const checks = demoSpotChecks(dossiers).filter((check) => check.period === period);
  return {
    renewals: renewalRows(dossiers).length,
    expiring: expiring.length,
    expired: expiring.filter((row) => row.dateFin !== null && row.dateFin < today).length,
    spotChecks: checks.length,
    spotChecksLeft: checks.filter((check) => check.result === null).length,
  };
}

export const artisansDemo: AdminDemoViews = {
  appels: () => ({ list: demoCalls() }),
  // Dossiers d'un statut, 50 par page, les plus anciens envois d'abord.
  artisans: ({ search }) => {
    const dossiers = demoDossiers();
    const status = artisanFileFilter(search.statut);
    const query = search.q?.trim() || null;
    const needle = query?.toLowerCase() ?? "";
    const page = parsePage(search.page);
    const order = status === "en_verification" ? 1 : -1;
    const files = dossiers
      .filter((d) => (status === "tous" ? d.status !== "brouillon" : d.status === status))
      .filter((d) => [d.a.name, d.a.city, d.a.siret].some((x) => x.toLowerCase().includes(needle)))
      .sort(
        (x, y) =>
          order * (x.submittedAt ?? "9").localeCompare(y.submittedAt ?? "9") ||
          x.a.id.localeCompare(y.a.id),
      );
    return {
      status,
      query,
      page,
      total: files.length,
      ...fileCounts(dossiers),
      rows: files.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((d) => ({
        id: d.a.id,
        name: d.a.name,
        status: d.status,
        detail: [d.a.tradeCodes.map(demoTradeLabel).join(", "), d.a.city, d.a.siret].join(" · "),
        docs: demoDocStates(d),
        submittedAt: d.submittedAt,
        software: false,
        apeWarning: !d.apeEligible,
      })),
    };
  },

  // Inscriptions en cours : brouillons, attestations attendues, validés pas encore visibles.
  "artisans-inscriptions": () => {
    const dossiers = demoDossiers();
    const now = Date.now();
    return {
      byStatus: fileCounts(dossiers).byStatus,
      rows: dossiers
        .flatMap((d) => (d.stalled ? [{ d, stalled: d.stalled }] : []))
        .sort((x, y) => x.stalled.since.localeCompare(y.stalled.since))
        .map(({ d, stalled }) => ({
          artisan_id: d.a.id,
          entreprise: d.a.name,
          etat: stalled.etat,
          manque: stalled.manque,
          depuis: stalled.since,
          relances: stalled.relances,
          // Dernière relance entre le début de l'attente et maintenant ; vide s'il n'y en a pas
          // (la base rend null, que le type généré ne connaît pas).
          derniere_relance:
            stalled.relances > 0
              ? new Date(now - (now - Date.parse(stalled.since)) / 4).toISOString()
              : "",
        })),
    };
  },

  "artisans-fiche": ({ id }) => demoFiche(id),

  conformite: () => {
    const dossiers = demoDossiers();
    return { counts: complianceCounts(dossiers), rows: renewalRows(dossiers) };
  },

  "conformite-echeances": () => {
    const dossiers = demoDossiers();
    return { counts: complianceCounts(dossiers), rows: expiringRows(dossiers) };
  },

  // Contrôles du mois, objectif (5 % des artisans validés), puis les mois précédents par page.
  "conformite-controles": ({ search }) => {
    const dossiers = demoDossiers();
    const page = parsePage(search.page);
    const period = spotCheckPeriod(parisToday());
    const checks = demoSpotChecks(dossiers).map(({ n, checked_by, ...check }) => {
      const dossier = dossiers.find((d) => d.a.n === n);
      return {
        ...check,
        artisanId: dossier?.a.id ?? null,
        name: dossier?.a.name ?? "—",
        checker: demoReviewerName(checked_by),
      };
    });
    const older = checks.filter((check) => check.period < period);
    return {
      counts: complianceCounts(dossiers),
      page,
      period,
      target: spotCheckTarget(dossiers.filter((d) => d.status === "valide").length),
      rows: checks.filter((check) => check.period === period),
      older: older.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      olderTotal: older.length,
    };
  },
};
