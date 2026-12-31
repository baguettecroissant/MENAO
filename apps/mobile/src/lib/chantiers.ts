import {
  chantierPayments,
  parseChantierMoneySummary,
  shortTitle,
  decennaleInsurer,
  journalSummary,
  journalTimeline,
  scheduleStatus,
  type JournalDay,
  type ChantierPayments,
  type JournalSummary,
  type RetentionView,
  type ScheduleTrancheStatus,
} from "@menao/core";
import type { Database } from "@menao/db";
import { fr } from "@/i18n/fr";
import { publicUrl } from "./project";
import { supabase } from "./supabase";
import { updateAuthorMap } from "./journal-authors";
// Liens signés gardés tant qu'ils sont valables (F-268) : une fiche relue garde ses photos.
import { signedUrlMap as signedUrls } from "./signed-urls";

type Fn = Database["public"]["Functions"];
export type ClientChantier = Fn["particulier_chantiers"]["Returns"][number];
export type RequestRow = Fn["particulier_requests"]["Returns"][number];
export type CancelReason = Fn["particulier_cancel_request"]["Args"]["p_reason"];
export type Draft = {
  id: string;
  title: string | null;
  city: string | null;
  createdAt: string;
};

const avatarOf = (path: string | null) => (path ? publicUrl("avatars", path) : null);

/** Adresse du chantier, ou à défaut son code postal et sa ville. */
export function chantierAddress(c: {
  adresse: string | null;
  code_postal: string | null;
  ville_nom: string | null;
}): string | null {
  return c.adresse || [c.code_postal, c.ville_nom].filter(Boolean).join(" ") || null;
}

/** États d'une recherche commencée, jamais envoyée. */
const DRAFT_STATUSES = ["brouillon", "criteres_valides"] as const;

export type MyChantiers = {
  chantiers: ClientChantier[];
  requests: RequestRow[];
  drafts: Draft[];
  cancelledByClient: Set<string>;
  /** Photo de couverture : par chemin (chantiers) et par projet (demandes en attente). */
  photoByPath: Map<string, string>;
  photoByProject: Map<string, string>;
  /** Lots d'un chantier à plusieurs métiers (ADR 0168) : nom du chantier, par projet. */
  chantierOf: Map<string, string>;
  /** Jours de travaux à venir posés par l'artisan, par chantier (« Prochaine intervention »). */
  workSlots: Map<string, { startsAt: string }[]>;
  /** Fin de validité des devis à signer, par chantier (F-491). */
  quoteValidUntil: Map<string, string | null>;
};

/** Jours de travaux pas encore finis des chantiers (lus avec les droits du client, RLS). */
async function upcomingWorkSlots(
  chantierIds: readonly string[],
): Promise<Map<string, { startsAt: string }[]>> {
  const slots = new Map<string, { startsAt: string }[]>();
  if (chantierIds.length === 0) return slots;
  const { data } = await supabase
    .from("chantier_work_slots")
    .select("chantier_id, starts_at")
    .in("chantier_id", [...chantierIds])
    .gt("ends_at", new Date().toISOString())
    .order("starts_at");
  for (const w of data ?? []) {
    slots.set(w.chantier_id, [...(slots.get(w.chantier_id) ?? []), { startsAt: w.starts_at }]);
  }
  return slots;
}

/**
 * « Mes chantiers » (F-12), comme sur le site : chantiers, demandes encore sans chantier,
 * recherches non envoyées. Lecture avec les droits du compte (RLS).
 */
export async function loadMyChantiers(): Promise<MyChantiers | null> {
  const [chantiers, requests, drafts, cancelled, sentQuotes] = await Promise.all([
    supabase.rpc("particulier_chantiers"),
    supabase.rpc("particulier_requests"),
    supabase
      .from("projects")
      .select("id, summary, description, ville_nom, created_at")
      .in("status", [...DRAFT_STATUSES])
      // Les lots d'un chantier (ADR 0167) restent dans leur chantier.
      .is("parent_project_id", null)
      .order("created_at", { ascending: false }),
    supabase.from("requests").select("id").not("cancellation_reason", "is", null),
    supabase.from("quotes").select("chantier_id, valid_until").eq("status", "envoye"),
  ]);
  if (chantiers.error || requests.error) return null;
  const pendingProjects = [
    ...new Set((requests.data ?? []).filter((r) => !r.chantier_id).map((r) => r.project_id)),
  ];
  const [{ data: projectPhotos }, { data: lotRows }] = pendingProjects.length
    ? await Promise.all([
        supabase
          .from("project_photos")
          .select("project_id, storage_path")
          .in("project_id", pendingProjects)
          .order("sort_order"),
        supabase
          .from("projects")
          .select("id, parent:parent_project_id(summary, trades(label))")
          .in("id", pendingProjects)
          .not("parent_project_id", "is", null),
      ])
    : [{ data: [] }, { data: [] }];
  const chantierOf = new Map(
    (lotRows ?? []).flatMap((lot) => {
      const label = lot.parent?.summary ?? lot.parent?.trades?.label;
      return label ? [[lot.id, label] as const] : [];
    }),
  );
  const firstPhoto = new Map<string, string>();
  for (const p of projectPhotos ?? []) {
    if (!firstPhoto.has(p.project_id)) firstPhoto.set(p.project_id, p.storage_path);
  }
  const [photoByPath, workSlots] = await Promise.all([
    signedUrls("project-photos", [
      ...(chantiers.data ?? []).map((c) => c.photo_path),
      ...firstPhoto.values(),
    ]),
    upcomingWorkSlots((chantiers.data ?? []).map((c) => c.chantier_id)),
  ]);
  const photoByProject = new Map(
    [...firstPhoto].flatMap(([project, path]) => {
      const url = photoByPath.get(path);
      return url ? [[project, url] as const] : [];
    }),
  );
  return {
    chantiers: chantiers.data ?? [],
    requests: requests.data ?? [],
    drafts: (drafts.data ?? []).map((d) => ({
      id: d.id,
      title: d.summary ? shortTitle(d.summary) : d.description ? shortTitle(d.description) : null,
      city: d.ville_nom,
      createdAt: d.created_at,
    })),
    cancelledByClient: new Set((cancelled.data ?? []).map((r) => r.id)),
    photoByPath,
    photoByProject,
    chantierOf,
    workSlots,
    quoteValidUntil: new Map((sentQuotes.data ?? []).map((q) => [q.chantier_id, q.valid_until])),
  };
}

/**
 * Recherche jamais envoyée supprimée avec ses photos, comme sur le site (F-491) : les photos
 * d'abord, le stockage ne laisse effacer que le propriétaire d'un projet qui existe encore. Un
 * échec garde la recherche ; renvoie le message d'erreur, null si tout est effacé.
 */
export async function deleteDraft(id: string): Promise<string | null> {
  const t = fr.myChantiers.drafts;
  const [project, sentLots] = await Promise.all([
    supabase
      .from("projects")
      .select("id, project_photos(storage_path)")
      .eq("id", id)
      .in("status", [...DRAFT_STATUSES])
      .maybeSingle(),
    // Lot déjà envoyé à un artisan : la suppression emporterait sa demande et son chantier.
    supabase
      .from("projects")
      .select("id")
      .eq("parent_project_id", id)
      .eq("status", "demande_envoyee")
      .limit(1),
  ]);
  if (project.error || sentLots.error) return t.deleteFailed;
  if (sentLots.data.length > 0) return t.deleteSent;
  if (!project.data) return null;
  const paths = project.data.project_photos.map((photo) => photo.storage_path);
  if (paths.length > 0) {
    const { error } = await supabase.storage.from("project-photos").remove(paths);
    if (error) return t.deleteFailed;
  }
  const { data, error } = await supabase
    .from("projects")
    .delete()
    .eq("id", id)
    .in("status", [...DRAFT_STATUSES])
    .select("id");
  return error || data.length === 0 ? t.deleteFailed : null;
}

export const artisanAvatar = avatarOf;

export type InvoiceDocumentKind = ReturnType<typeof invoiceDocumentKind>;

export type ChantierDocument = {
  kind: "devis" | "avenant" | InvoiceDocumentKind | "pv";
  numero: string;
  date: string;
  id: string;
  /** Devis signé (PDF signé chez le prestataire). */
  signed: boolean;
  /** Facture d'acompte d'un avenant ou avoir de trop-perçu (lot 112 F2) : numéro de l'avenant. */
  amendmentNumber?: number | null;
};

/** Numéro de l'avenant d'une facture lue avec `amendment:quote_amendments(number)`. */
export const invoiceAmendmentNumber = (invoice: {
  amendment?: { number: number | null } | null;
}): number | null => invoice.amendment?.number ?? null;

/** Avenant signé lu dans `quote_amendments` (ce que la base laisse lire, RLS). */
export type SignedAmendmentRow = { id: string; number: number | null; signed_at: string | null };

/**
 * Avenants signés dans le dossier du chantier (lot 112 F1, ADR 0488), après le devis, comme sur le
 * site : « Avenant n° n », daté de la signature ; le PDF signé s'ouvre au toucher.
 */
export function amendmentDocuments(rows: readonly SignedAmendmentRow[]): ChantierDocument[] {
  return rows.flatMap((a) =>
    a.number && a.signed_at
      ? [
          {
            kind: "avenant" as const,
            numero: "",
            date: a.signed_at,
            id: a.id,
            signed: true,
            amendmentNumber: a.number,
          },
        ]
      : [],
  );
}

/**
 * Documents d'un chantier, dans l'ordre du dossier, comme sur le site : dernière version envoyée
 * du devis, avenants signés, factures d'acompte et de solde, PV de réception signé.
 */
export function chantierDocuments(input: {
  quote:
    | {
        id: string;
        status: string;
        numero: string | null;
        signed_at: string | null;
        sent_at: string | null;
      }
    | null
    | undefined;
  invoices: readonly {
    id: string;
    numero: string;
    kind: string;
    issued_on: string;
    amendment?: { number: number | null } | null;
  }[];
  reception:
    { id: string; numero: string; status: string; signed_at: string | null } | null | undefined;
  createdAt: string;
  /** Avenants signés du chantier (lot 112 F1) ; aucun si absent. */
  amendments?: readonly SignedAmendmentRow[];
}): ChantierDocument[] {
  const { quote, reception } = input;
  return [
    ...(quote?.numero
      ? [
          {
            kind: "devis" as const,
            numero: quote.numero,
            date: quote.signed_at ?? quote.sent_at ?? input.createdAt,
            id: quote.id,
            signed: quote.status === "signe",
          },
        ]
      : []),
    ...amendmentDocuments(input.amendments ?? []),
    ...input.invoices.map((i) => ({
      // Facture du démarrage nommée comme sur le site (F-262).
      kind: invoiceDocumentKind(i.kind),
      numero: i.numero,
      date: i.issued_on,
      id: i.id,
      signed: false,
      amendmentNumber: invoiceAmendmentNumber(i),
    })),
    ...(reception?.status === "signe" && reception.signed_at
      ? [
          {
            kind: "pv" as const,
            numero: reception.numero,
            date: reception.signed_at,
            id: reception.id,
            signed: true,
          },
        ]
      : []),
  ];
}

/**
 * Type d'une facture dans le dossier : acompte, acompte du démarrage, solde, situation, avoir ou
 * acompte d'un avenant (lot 112 F2) ; les autres comptent comme un acompte.
 */
export function invoiceDocumentKind(
  kind: string,
): "acompte" | "demarrage" | "solde" | "situation" | "avoir" | "acompte_avenant" {
  return kind === "solde" ||
    kind === "demarrage" ||
    kind === "situation" ||
    kind === "avoir" ||
    kind === "acompte_avenant"
    ? kind
    : "acompte";
}

export type DocumentSection = {
  chantierId: string;
  projectId: string;
  title: string;
  /** Artisan du chantier, sous son titre (refonte « Nette », lot 11). */
  artisan: string | null;
  documents: ChantierDocument[];
};

/**
 * « Mes documents » (maquette « Mes chantiers - Mobile », onglet Documents), comme sur le site :
 * devis, avenants signés, factures et PV de tous les chantiers du client, par chantier. null en cas d'erreur.
 */
export async function loadMyDocuments(): Promise<DocumentSection[] | null> {
  const [
    chantiers,
    { data: quotes },
    { data: invoices },
    { data: receptions },
    { data: amendments },
  ] = await Promise.all([
    supabase.rpc("particulier_chantiers"),
    supabase
      .from("quotes")
      .select("id, chantier_id, status, numero, sent_at, signed_at, version")
      .neq("status", "brouillon")
      .order("version", { ascending: false }),
    supabase
      .from("invoices")
      .select("id, chantier_id, numero, kind, issued_on, amendment:quote_amendments(number)")
      .order("issued_on"),
    supabase
      .from("receptions")
      .select("id, chantier_id, numero, status, signed_at")
      .eq("status", "signe"),
    // Avenants signés (lot 112 F1), comme dans le dossier du chantier.
    supabase
      .from("quote_amendments")
      .select("id, chantier_id, number, signed_at")
      .eq("status", "signe")
      .order("signed_at"),
  ]);
  if (chantiers.error) return null;
  return (chantiers.data ?? []).flatMap((c) => {
    const documents = chantierDocuments({
      // Dernière version envoyée du devis, comme dans le dossier du chantier.
      quote: (quotes ?? []).find((q) => q.chantier_id === c.chantier_id && q.numero),
      invoices: (invoices ?? []).filter((i) => i.chantier_id === c.chantier_id),
      reception: (receptions ?? []).find((r) => r.chantier_id === c.chantier_id),
      createdAt: c.created_at,
      amendments: (amendments ?? []).filter((a) => a.chantier_id === c.chantier_id),
    });
    return documents.length
      ? [
          {
            chantierId: c.chantier_id,
            projectId: c.project_id,
            title: c.title,
            artisan: c.artisan_name ?? null,
            documents,
          },
        ]
      : [];
  });
}

/** PV de réception (F-25, F-26) : réserves, levée signalée par l'artisan. */
export type ChantierReception = {
  id: string;
  numero: string;
  status: string;
  reserves: string | null;
  signedAt: string | null;
  liftSignaledAt: string | null;
  liftMessage: string | null;
};

export type ChantierDetail = {
  c: ClientChantier;
  /** Fin de validité du devis en cours (F-491). */
  quoteValidUntil?: string | null;
  coverUrl: string | null;
  avatarUrl: string | null;
  journal: JournalSummary;
  /** Fil du suivi par jour (refonte « Nette », lot 6), le plus récent en tête. */
  timeline: JournalDay[];
  /** Lien signé de chaque photo du journal, par chemin. */
  photoUrlByPath: Record<string, string>;
  /** Auteur des entrées d'un collègue ou d'un membre de l'équipe (ADR 0243). */
  journalAuthors: Record<string, string>;
  photoUrls: string[];
  payments: { status: Database["public"]["Enums"]["payment_status"]; amountCents: number }[];
  /** Échéancier du devis signé, chaque tranche reçue ou non (F-262). */
  tranches: ScheduleTrancheStatus[];
  /** Argent du chantier lu en base (chantier_money_summary, F-297) : avenants, situations. */
  money?: ChantierPayments | null;
  /** Retenue de garantie du devis signé (lot 114), lue dans le même résumé. */
  retention?: RetentionView;
  documents: ChantierDocument[];
  reception: ChantierReception | null;
  /** Signalement encore ouvert sur ce chantier (F-42). */
  openTicketId: string | null;
  /** Assureur décennal repris du devis figé (garanties après la réception). */
  insurer: { name: string; policy: string | null } | null;
  /** Attestation décennale vérifiée de l'artisan, consultable (F-269). */
  decennaleAttestation: boolean;
  /** Avis déjà laissé sur ce chantier (F-28). */
  reviewed: boolean;
  /** Jours de travaux à venir (« Prochaine intervention », F-268). */
  workSlots: { startsAt: string }[];
  /** Photos des réserves (client) et de leur levée (artisan), par lien signé (F-268). */
  receptionPhotos: { reserve: string[]; levee: string[] };
  /** Photos prises par l'artisan pendant la visite (F-270, ADR 0466). */
  visitPhotos?: string[];
};

/** Vue d'un chantier (F-12) : avancement, journal de l'artisan, paiements, documents et PV. */
export async function loadChantier(id: string): Promise<ChantierDetail | null> {
  const { data: rows } = await supabase.rpc("particulier_chantiers", { p_chantier_id: id });
  const c = rows?.[0];
  if (!c) return null;
  // Auteur des entrées d'un membre de l'équipe (ADR 0243), lu en parallèle.
  const authorsRead = supabase.rpc("chantier_update_authors", { p_chantier_id: id });
  const [
    { data: updates },
    { data: quotes },
    { data: payments },
    { data: invoices },
    { data: reception },
    { data: openTicket },
    { data: review },
    { data: attestation },
    workSlots,
    { data: receptionPhotos },
    { data: visitRows },
    { data: moneySummary },
    { data: signedAmendments },
  ] = await Promise.all([
    supabase
      .from("chantier_updates")
      .select("id, kind, message, storage_path, created_at")
      .eq("chantier_id", id),
    supabase
      .from("quotes")
      .select(
        "id, status, numero, signed_at, sent_at, valid_until, payment_schedule, decennale:document->issuer->decennale",
      )
      .eq("chantier_id", id)
      .neq("status", "brouillon")
      .order("version", { ascending: false })
      .limit(1),
    supabase.from("payments").select("kind, status, amount_cents, paid_at").eq("chantier_id", id),
    supabase
      .from("invoices")
      .select("id, numero, kind, issued_on, amendment:quote_amendments(number)")
      .eq("chantier_id", id)
      .order("issued_on"),
    supabase
      .from("receptions")
      .select("id, numero, status, reserves, signed_at, lift_signaled_at, lift_message")
      .eq("chantier_id", id)
      .maybeSingle(),
    supabase
      .from("tickets")
      .select("id")
      .eq("chantier_id", id)
      .eq("type", "litige")
      .neq("status", "resolu")
      .maybeSingle(),
    supabase.from("reviews").select("id").eq("chantier_id", id).maybeSingle(),
    supabase.rpc("chantier_decennale_attestation", { p_chantier_id: id }),
    upcomingWorkSlots([id]),
    supabase
      .from("reception_photos")
      .select("phase, storage_path")
      .eq("chantier_id", id)
      .order("created_at"),
    supabase.from("visit_photos").select("storage_path").eq("chantier_id", id).order("created_at"),
    // Argent du chantier (F-297) : avenants, situations, vrai solde (app.quote_balance).
    supabase.rpc("chantier_money_summary", { p_chantier_id: id }),
    // Avenants signés : documents du dossier (lot 112 F1), comme sur le site.
    supabase
      .from("quote_amendments")
      .select("id, number, signed_at")
      .eq("chantier_id", id)
      .eq("status", "signe")
      .order("signed_at"),
  ]);
  const moneyRead = parseChantierMoneySummary(moneySummary);
  const visitPaths = (visitRows ?? []).map((r) => r.storage_path);
  const entries = (updates ?? []).map((u) => ({
    id: u.id,
    kind: u.kind,
    message: u.message,
    storagePath: u.storage_path,
    createdAt: u.created_at,
  }));
  const journal = journalSummary(entries);
  const [journalPhotos, cover, receptionUrls, visitUrls] = await Promise.all([
    signedUrls("chantier-photos", journal.photos),
    signedUrls("project-photos", [c.photo_path]),
    signedUrls("chantier-photos", visitPaths),
    signedUrls(
      "chantier-photos",
      (receptionPhotos ?? []).map((r) => r.storage_path),
    ),
  ]);
  const receptionOf = (phase: string) =>
    (receptionPhotos ?? []).flatMap((r) => {
      const url = r.phase === phase ? receptionUrls.get(r.storage_path) : undefined;
      return url ? [url] : [];
    });
  const quote = quotes?.[0];
  const documents = chantierDocuments({
    quote,
    invoices: invoices ?? [],
    reception,
    createdAt: c.created_at,
    amendments: signedAmendments ?? [],
  });
  return {
    c,
    quoteValidUntil: quote?.valid_until ?? null,
    coverUrl: c.photo_path ? (cover.get(c.photo_path) ?? null) : null,
    avatarUrl: avatarOf(c.artisan_avatar_path),
    journal,
    timeline: journalTimeline(entries),
    photoUrlByPath: Object.fromEntries(journalPhotos),
    journalAuthors: updateAuthorMap((await authorsRead).data),
    photoUrls: journal.photos.flatMap((p) => {
      const url = journalPhotos.get(p);
      return url ? [url] : [];
    }),
    payments: (payments ?? []).map((p) => ({ status: p.status, amountCents: p.amount_cents })),
    tranches:
      quote?.status === "signe"
        ? scheduleStatus(
            (quote.payment_schedule ?? []) as { trigger: string; amount_cents?: number }[],
            (payments ?? []).map((p) => ({ kind: p.kind, status: p.status, paidAt: p.paid_at })),
          )
        : [],
    documents,
    reception: reception
      ? {
          id: reception.id,
          numero: reception.numero,
          status: reception.status,
          reserves: reception.reserves,
          signedAt: reception.signed_at,
          liftSignaledAt: reception.lift_signaled_at,
          liftMessage: reception.lift_message,
        }
      : null,
    openTicketId: openTicket?.id ?? null,
    insurer: decennaleInsurer(quote?.decennale),
    money: moneyRead ? chantierPayments(moneyRead) : null,
    retention: moneyRead?.retention ?? null,
    decennaleAttestation: (attestation ?? []).length > 0,
    reviewed: review !== null,
    workSlots: workSlots.get(id) ?? [],
    receptionPhotos: { reserve: receptionOf("reserve"), levee: receptionOf("levee") },
    visitPhotos: visitPaths.flatMap((p) => {
      const url = visitUrls.get(p);
      return url ? [url] : [];
    }),
  };
}

/**
 * Attestation décennale de l'artisan (F-269, ADR 0465), comme sur le site : la base ne la renvoie
 * qu'au client d'un chantier qui a reçu un devis ; URL signée d'une minute (espace privé
 * « artisan-documents », CLAUDE.md règle 8), refaite à chaque ouverture. Null en cas d'échec.
 */
export async function decennaleAttestationUrl(chantierId: string): Promise<string | null> {
  const { data } = await supabase.rpc("chantier_decennale_attestation", {
    p_chantier_id: chantierId,
  });
  const path = data?.[0]?.storage_path;
  if (!path) return null;
  const { data: signed } = await supabase.storage
    .from("artisan-documents")
    .createSignedUrl(path, 60);
  return signed?.signedUrl ?? null;
}

/** Annulation du chantier par le client (F-12), avant tout devis signé : motif, mot facultatif. */
export async function cancelChantier(
  chantierId: string,
  reason: CancelReason,
  comment: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("particulier_cancel_chantier", {
    p_chantier_id: chantierId,
    p_reason: reason,
    ...(comment.trim() ? { p_comment: comment.trim().slice(0, 500) } : {}),
  });
  if (!error) return null;
  return error.code === "22023" ? error.message : fr.errors.generic;
}

/** Annulation d'une demande par le client (F-11), avec un motif ; l'artisan est prévenu. */
export async function cancelRequest(
  requestId: string,
  reason: CancelReason,
  comment: string,
): Promise<string | null> {
  const { error } = await supabase.rpc("particulier_cancel_request", {
    p_request_id: requestId,
    p_reason: reason,
    ...(comment.trim() ? { p_comment: comment.trim().slice(0, 500) } : {}),
  });
  if (!error) return null;
  return error.code === "22023" ? error.message : fr.errors.generic;
}

/** Nom de chaque projet des demandes (sujet, sinon métier) : « Rendez-vous à choisir ». */
export function projectTitles(requests: readonly RequestRow[]): Map<string, string> {
  const titles = new Map<string, string>();
  for (const r of requests) {
    const title = r.summary ? shortTitle(r.summary) : r.trade_label;
    if (title && !titles.has(r.project_id)) titles.set(r.project_id, title);
  }
  return titles;
}
