import {
  companyCompliance,
  MONITORED_DOCUMENT_TYPES,
  type CompanyCompliance,
  type RequiredDocumentType,
} from "@menao/core";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";
import { documentRows, type DocumentRow } from "./document-rows";

/** Une pièce déposée, avec ce qui la décrit. */
export type Paper = {
  id: string;
  type: string;
  status: string;
  date_emission: string | null;
  date_fin: string | null;
  numero: string | null;
  assureur: string | null;
  couverture: string | null;
  refusal_reason: string | null;
  /** Absent d'une vérification faite au registre (ADR 0217) : pas de fichier à montrer. */
  storage_path: string | null;
  verso_path: string | null;
};

/** « Mes papiers » d'un artisan validé (F-455) : mêmes règles que le site (`companyCompliance`). */
export type CompanyPapers = Pick<CompanyCompliance, "lines" | "renewal"> & {
  documents: Paper[];
  /** Pièces surveillées, que l'artisan remplace lui-même (F-51). */
  replaceable: readonly RequiredDocumentType[];
  /** Décennale : métiers déclarés non soumis (ADR 0116). */
  exempt: boolean;
};

export type MyDocuments = {
  status: string;
  rows: DocumentRow[];
  /** Artisan validé ou suspendu seulement ; sinon, les pièces du dossier d'inscription. */
  papers: CompanyPapers | null;
};

/** Documents de l'artisan connecté (ADR 0123), lus avec les droits du compte (RLS). */
export async function loadMyDocuments(): Promise<MyDocuments | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: artisan } = await supabase
    .from("artisans")
    .select(
      "status, logiciel, decennale_non_soumis, registre_statut, sirene_checked_at, sirene_active, artisan_documents(id, type, source, status, date_emission, date_fin, numero, assureur, couverture, refusal_reason, storage_path, verso_path, created_at)",
    )
    .eq("id", await myArtisanKey())
    .maybeSingle();
  if (!artisan) return null;
  const documents = artisan.artisan_documents;
  // Logiciel seul (F-515) : papiers d'un artisan en service, sans dossier à envoyer.
  const status = artisan.logiciel ? ("valide" as const) : artisan.status;
  const active = status === "valide" || status === "suspendu";
  const compliance = active
    ? companyCompliance(documents, {
        decennaleExempt: artisan.decennale_non_soumis,
        registryVerified: artisan.sirene_checked_at !== null && artisan.sirene_active === true,
      })
    : null;
  return {
    status,
    rows: documentRows(
      {
        status,
        decennaleExempt: artisan.decennale_non_soumis,
        registryStatus: artisan.registre_statut,
      },
      documents,
    ),
    papers: compliance && {
      lines: compliance.lines,
      renewal: compliance.renewal,
      documents: documents.filter((doc) => doc.status !== "remplace"),
      replaceable: MONITORED_DOCUMENT_TYPES,
      exempt: artisan.decennale_non_soumis,
    },
  };
}

/** URL signée de courte durée (5 min) : les papiers restent privés (spec F-43). */
export async function signedPaperUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from("artisan-documents").createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}
