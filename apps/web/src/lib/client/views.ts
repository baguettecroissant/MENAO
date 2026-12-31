import "server-only";
import {
  CLIENT_FAQ,
  clientArtisans,
  clientHeroMood,
  clientTodos,
  canReview,
  conversationLock,
  homeName,
  homePlaceLine,
  homeWorks,
  requestsAwaitingAnswer,
  reviewStars,
  scheduleStatus,
  sortHomes,
  chantierPayments,
  parseChantierMoneySummary,
  type ChantierStatus,
  type PaymentStatus,
} from "@menao/core";
import { quoteDocumentModel, quotePdfData, type QuoteDocument } from "@menao/documents";
import type { ChantierDocument } from "@/components/chantier/chantier-dossier";
import type { ConversationMessage } from "@/components/messages/conversation";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { parseAmendmentDocument, type AmendmentView } from "@/lib/amendments/view";
import { avatarUrl, signedUrlMap } from "@/lib/chantier/storage";
import { documentLogoUrl } from "@/lib/documents/logo";
import { formatDay } from "@/lib/format";
import { dayLabel, loadConversation, loadConversationBlock } from "@/lib/messages/conversation";
import { qrSvg } from "@/lib/qr";
import { seoCatalog } from "@/lib/site/catalog";
import type { Database } from "@menao/db";
import type { createClient } from "@/lib/supabase/server";
import { mustRead } from "@/lib/supabase/must-read";

/**
 * Vues de l'espace client (navigation sans serveur, ADR 0417) : ce qu'affiche chaque écran, lu au
 * premier chargement (page) et d'avance (action serveur). Mêmes lectures que les pages : la base
 * ne renvoie au particulier que ses chantiers, devis et messages (RLS, fonctions dédiées).
 */

type Client = Awaited<ReturnType<typeof createClient>>;
type Session = { supabase: Client; userId: string };

const record = (map: Map<string, string>) => Object.fromEntries(map);

/** Code du métier de chaque projet (pastilles de couleur, F-237). */
async function projectTradeCodes(supabase: Client, ids: readonly string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return {} as Record<string, string>;
  const { data } = await supabase.from("projects").select("id, trade_code").in("id", unique);
  return Object.fromEntries(
    (data ?? []).flatMap((p) => (p.trade_code ? [[p.id, p.trade_code] as const] : [])),
  );
}

/** Logement principal du particulier (F-237), ou null. */
const LOGEMENT_COLUMNS =
  "id, usage, nom, created_at, adresse, code_postal, ville_nom, type, etage, ascenseur, surface_m2, pieces, annee_construction, chauffage, statut, updated_at";

/** Prénom du particulier, pour « Bonjour … ». */
async function firstName(supabase: Client, userId: string) {
  const { data } = await supabase
    .from("profiles")
    .select("first_name")
    .eq("user_id", userId)
    .maybeSingle();
  return data?.first_name?.trim() || null;
}

/** « Mes chantiers » (F-12) : chantiers, demandes, recherches commencées, créneaux proposés. */
/**
 * Jours de travaux pas encore finis des chantiers, par chantier (lus avec les droits du client) :
 * « Prochain passage » compte les jours posés par l'artisan (F-268).
 */
async function upcomingWorkSlots(
  supabase: Session["supabase"],
  chantierIds: readonly string[],
): Promise<Record<string, { startsAt: string }[]>> {
  if (chantierIds.length === 0) return {};
  const { data } = await supabase
    .from("chantier_work_slots")
    .select("chantier_id, starts_at")
    .in("chantier_id", [...chantierIds])
    .gt("ends_at", new Date().toISOString())
    .order("starts_at");
  const slots: Record<string, { startsAt: string }[]> = {};
  for (const w of data ?? []) {
    (slots[w.chantier_id] ??= []).push({ startsAt: w.starts_at });
  }
  return slots;
}

export async function loadHomeView({ supabase, userId }: Session) {
  const [
    { data: chantierRows },
    { data: requestRows },
    { data: draftRows },
    { data: cancelled },
    { data: reviews },
    { data: lifts },
    { data: proposalRows },
    { data: amendmentRows },
  ] = await Promise.all([
    supabase.rpc("particulier_chantiers"),
    supabase.rpc("particulier_requests"),
    // Recherches commencées sans demande envoyée (ADR 0040).
    supabase
      .from("projects")
      .select("id, status, summary, description, ville_nom, created_at, trades(label)")
      .in("status", ["brouillon", "criteres_valides"])
      // Les lots d'un chantier (ADR 0167) restent dans leur chantier.
      .is("parent_project_id", null)
      .order("created_at", { ascending: false }),
    // Demandes annulées par le client lui-même (motif renseigné).
    supabase.from("requests").select("id").not("cancellation_reason", "is", null),
    // « À faire maintenant » (ADR 0132) : avis déjà laissés et levées de réserves signalées.
    supabase.from("reviews").select("chantier_id").eq("particulier_id", userId),
    supabase
      .from("receptions")
      .select("chantier_id")
      .not("lift_signaled_at", "is", null)
      .is("lifted_at", null),
    // Accepter en un toucher (ADR 0222) : créneaux proposés, en attente du choix du client.
    supabase.rpc("particulier_slot_proposals"),
    // Avenants envoyés, à signer (F-461).
    supabase.from("quote_amendments").select("chantier_id, total_ttc_cents").eq("status", "envoye"),
  ]);
  const chantiers = chantierRows ?? [];
  // Accueil vivant (F-237) : prénom, logement, métiers, dates du devis à signer.
  const [name, { data: logement }, tradeCodes, { data: sentQuotes }, { trades }] =
    await Promise.all([
      firstName(supabase, userId),
      supabase
        .from("client_logements")
        .select(LOGEMENT_COLUMNS)
        .eq("kind", "principale")
        .maybeSingle(),
      projectTradeCodes(supabase, [
        ...chantiers.map((c) => c.project_id),
        ...(requestRows ?? []).map((r) => r.project_id),
      ]),
      supabase
        .from("quotes")
        .select("chantier_id, sent_at, valid_until")
        .eq("status", "envoye")
        .in(
          "chantier_id",
          chantiers.map((c) => c.chantier_id),
        ),
      seoCatalog(),
    ]);
  const requests = requestRows ?? [];
  const pending = requests.filter((r) => !r.chantier_id);
  // Mêmes règles que l'accueil de l'application (`clientTodos`, @menao/core).
  const reviewed = new Set((reviews ?? []).map((r) => r.chantier_id));
  const liftSignaled = new Set((lifts ?? []).map((r) => r.chantier_id));
  const toSign = new Map((amendmentRows ?? []).map((a) => [a.chantier_id, a.total_ttc_cents]));
  const validUntil = new Map((sentQuotes ?? []).map((q) => [q.chantier_id, q.valid_until]));
  const todos = clientTodos(
    chantiers.map((c) => ({
      chantier_id: c.chantier_id,
      title: c.title,
      artisan_name: c.artisan_name,
      quote_total_ttc_cents: c.quote_total_ttc_cents,
      status: c.status as ChantierStatus,
      quoteId: c.quote_id,
      quoteStatus: c.quote_status,
      quoteValidUntil: validUntil.get(c.chantier_id) ?? null,
      depositCents: c.deposit_cents,
      depositStatus: c.deposit_status as PaymentStatus | null,
      balanceCents: c.balance_cents,
      balanceStatus: c.balance_status as PaymentStatus | null,
      // Paiement au démarrage (F-146) : oublié de « À faire » jusqu'au check-up (ADR 0454).
      startCents: c.start_payment_cents,
      startStatus: c.start_payment_status as PaymentStatus | null,
      amendmentCents: toSign.get(c.chantier_id) ?? null,
      liftSignaled: liftSignaled.has(c.chantier_id),
      reviewed: reviewed.has(c.chantier_id),
    })),
  );

  // Photos : première photo du projet de chaque chantier et de chaque demande en attente.
  const pendingProjects = [...new Set(pending.map((r) => r.project_id))];
  const [{ data: projectPhotos }, { data: lotRows }, { data: urgentRows }] = pendingProjects.length
    ? await Promise.all([
        supabase
          .from("project_photos")
          .select("project_id, storage_path")
          .in("project_id", pendingProjects)
          .order("sort_order"),
        // Chantier à plusieurs métiers (ADR 0168) : les lots, situés dans leur chantier.
        supabase
          .from("projects")
          .select("id, parent:parent_project_id(summary, trades(label))")
          .in("id", pendingProjects)
          .not("parent_project_id", "is", null),
        // Lumière du bandeau (lot 97) : demandes urgentes encore sans réponse.
        supabase.from("projects").select("id").in("id", pendingProjects).eq("urgence", true),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];
  const urgentProjects = new Set((urgentRows ?? []).map((p) => p.id));
  const heroMood = clientHeroMood({
    chantiers: chantiers.length,
    requests: requests.length,
    urgentAwaiting: requestsAwaitingAnswer(pending, new Date()).filter((r) =>
      urgentProjects.has(r.project_id),
    ).length,
    todoKinds: todos.map((todo) => todo.kind),
  });
  const chantierOf = Object.fromEntries(
    (lotRows ?? []).flatMap((lot) => {
      const label = lot.parent?.summary ?? lot.parent?.trades?.label;
      return label ? [[lot.id, label] as const] : [];
    }),
  );
  const firstPhoto = new Map<string, string>();
  for (const p of projectPhotos ?? [])
    if (!firstPhoto.has(p.project_id)) firstPhoto.set(p.project_id, p.storage_path);
  const [signed, workSlots] = await Promise.all([
    signedUrlMap(supabase, "project-photos", [
      ...chantiers.map((c) => c.photo_path),
      ...firstPhoto.values(),
    ]),
    upcomingWorkSlots(
      supabase,
      chantiers.map((c) => c.chantier_id),
    ),
  ]);
  const projectPhotoUrls = Object.fromEntries(
    [...firstPhoto].flatMap(([project, path]) => {
      const url = signed.get(path);
      return url ? [[project, url] as const] : [];
    }),
  );
  const avatars = Object.fromEntries(
    [...chantiers, ...requests].flatMap((row) => {
      const url = avatarUrl(supabase, row.artisan_avatar_path);
      return url ? [[row.artisan_id, url] as const] : [];
    }),
  );
  // Maquette « Mes chantiers - Modale » : seulement une fois l'application publiée.
  const appStore = env.NEXT_PUBLIC_APP_STORE_URL ?? null;
  const playStore = env.NEXT_PUBLIC_PLAY_STORE_URL ?? null;
  return {
    firstName: name,
    heroMood,
    logement: logement ?? null,
    tradeCodes,
    quoteDates: Object.fromEntries(
      (sentQuotes ?? []).map((q) => [
        q.chantier_id,
        { sentAt: q.sent_at, validUntil: q.valid_until },
      ]),
    ),
    trades,
    chantiers,
    requests,
    drafts: draftRows ?? [],
    cancelledByClient: (cancelled ?? []).map((r) => r.id),
    todos,
    // Chantiers déjà notés : « Noter {artisan} » sur les autres chantiers clôturés (ADR 0439).
    reviewedChantiers: [...reviewed],
    photoUrls: record(signed),
    workSlots,
    projectPhotoUrls,
    avatars,
    chantierOf,
    // Nom du projet au-dessus des créneaux, comme dans l'appli (ADR 0439) : sujet, sinon métier.
    proposals: (proposalRows ?? [])
      .filter((p) => p.slots.length > 0)
      .map((p) => {
        const request = requests.find((r) => r.project_id === p.project_id);
        return {
          id: p.proposal_id,
          requestId: p.request_id,
          artisan: p.artisan_name,
          project: request?.summary ?? request?.trade_label ?? null,
          slots: p.slots,
          message: p.message ?? null,
        };
      }),
    appDownload:
      appStore || playStore
        ? {
            qr: qrSvg(`${env.NEXT_PUBLIC_SITE_URL}/application`),
            appStoreUrl: appStore,
            playStoreUrl: playStore,
          }
        : null,
  };
}

export type HomeView = Awaited<ReturnType<typeof loadHomeView>>;

/** Messages du client (F-40) : une conversation par chantier, la plus récente en premier. */
export async function loadMessagesView({ supabase }: Session) {
  const { data } = await supabase.rpc("my_conversations");
  const rows = data ?? [];
  const avatars = Object.fromEntries(
    rows.flatMap((r) => {
      const url = avatarUrl(supabase, r.other_avatar_path);
      return r.other_avatar_path && url ? [[r.other_avatar_path, url] as const] : [];
    }),
  );
  // Couleur du métier sur chaque conversation (F-237).
  const { data: links } = rows.length
    ? await supabase
        .from("chantiers")
        .select("id, project_id")
        .in(
          "id",
          rows.map((r) => r.chantier_id),
        )
    : { data: [] };
  const byProject = await projectTradeCodes(
    supabase,
    (links ?? []).flatMap((l) => (l.project_id ? [l.project_id] : [])),
  );
  const tradeCodes = Object.fromEntries(
    (links ?? []).flatMap((l) => {
      const code = l.project_id ? byProject[l.project_id] : undefined;
      return code ? [[l.id, code] as const] : [];
    }),
  );
  return { rows, avatars, tradeCodes };
}

export type MessagesView = Awaited<ReturnType<typeof loadMessagesView>>;

/** « Mes documents » : devis, avenants signés, factures et PV de tous les chantiers. */
export async function loadDocumentsView({ supabase }: Session) {
  const d = fr.chantier.dossier;
  const [
    { data: chantiers },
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
      .select("id, chantier_id, numero, kind, issued_on, avenant:document->amendment->number")
      .order("issued_on"),
    supabase
      .from("receptions")
      .select("id, chantier_id, numero, status, signed_at")
      .eq("status", "signe"),
    // Avenants signés (lot 112 F1), comme dans le dossier du chantier.
    supabase
      .from("quote_amendments")
      .select("id, chantier_id, quote_id, number, signed_at")
      .eq("status", "signe")
      .order("number"),
  ]);

  const sections = (chantiers ?? []).flatMap((c) => {
    // Dernière version envoyée du devis, comme dans le dossier du chantier.
    const quote = (quotes ?? []).find((q) => q.chantier_id === c.chantier_id && q.numero);
    const documents: ChantierDocument[] = [
      ...(quote?.numero
        ? [
            {
              href: `/devis/${quote.id}/pdf`,
              title: quote.status === "signe" ? d.signedQuote : d.quote,
              kind: "devis" as const,
              signed: quote.status === "signe",
              meta: d.meta(
                quote.numero,
                formatDay(quote.signed_at ?? quote.sent_at ?? c.created_at),
              ),
            },
          ]
        : []),
      ...(amendments ?? [])
        .filter((a) => a.chantier_id === c.chantier_id)
        .map((a) => ({
          href: `/devis/${a.quote_id}/avenants/${a.id}/pdf`,
          title: fr.clientAmendment.document(a.number ?? 0),
          kind: "devis" as const,
          signed: true,
          meta: a.signed_at ? formatDay(a.signed_at) : "",
        })),
      ...(invoices ?? [])
        .filter((i) => i.chantier_id === c.chantier_id)
        .map((i) => ({
          href: `/factures/${i.id}/pdf`,
          title:
            typeof i.avenant === "number"
              ? d.invoiceAmendment(d.invoice[i.kind], i.avenant)
              : d.invoice[i.kind],
          kind: "facture" as const,
          meta: d.meta(i.numero, formatDay(i.issued_on)),
        })),
      ...(receptions ?? [])
        .filter((r) => r.chantier_id === c.chantier_id && r.signed_at)
        .map((r) => ({
          href: `/receptions/${r.id}/pdf`,
          title: fr.chantier.reception.pvDocument,
          kind: "pv" as const,
          meta: d.meta(r.numero, formatDay(r.signed_at ?? c.created_at)),
        })),
    ];
    return documents.length
      ? [
          {
            id: c.chantier_id,
            projectId: c.project_id,
            title: c.title,
            issuer: c.artisan_name ?? null,
            documents,
          },
        ]
      : [];
  });
  return {
    sections,
    tradeCodes: await projectTradeCodes(
      supabase,
      sections.map((section) => section.projectId),
    ),
  };
}

export type DocumentsView = Awaited<ReturnType<typeof loadDocumentsView>>;

/** « Invitez votre artisan de confiance » (ADR 0162) : métiers et invitations envoyées. */
export async function loadInviteView({ supabase, userId }: Session) {
  const [{ data: trades }, { data: invitations }] = await Promise.all([
    supabase.from("trades").select("code, label").order("sort_order"),
    supabase
      .from("artisan_invitations")
      .select("id, company, status, created_at")
      .eq("particulier_id", userId)
      .order("created_at", { ascending: false }),
  ]);
  return { trades: trades ?? [], invitations: invitations ?? [] };
}

export type InviteView = Awaited<ReturnType<typeof loadInviteView>>;

/**
 * « Mes artisans » (F-237) : les artisans des chantiers du particulier, une carte chacun
 * (`clientArtisans`), avec la note qu'il leur a donnée.
 */
export async function loadArtisansView({ supabase, userId }: Session) {
  const [{ data: chantierRows }, { data: reviews }] = await Promise.all([
    supabase.rpc("particulier_chantiers"),
    supabase
      .from("reviews")
      .select("chantier_id, artisan_id, score")
      .eq("particulier_id", userId)
      .order("created_at", { ascending: false }),
  ]);
  const artisans = clientArtisans(
    (chantierRows ?? []).map((c) => ({ ...c, status: c.status as ChantierStatus })),
  );
  const [tradeCodes, photos] = await Promise.all([
    projectTradeCodes(
      supabase,
      artisans.map((a) => a.project_id),
    ),
    signedUrlMap(
      supabase,
      "project-photos",
      artisans.map((a) => a.photo_path),
    ),
  ]);
  // Note la plus récente laissée à chaque artisan, en étoiles (score sur 100, comme l'appli).
  const scores = new Map<string, number>();
  for (const r of reviews ?? []) {
    if (!scores.has(r.artisan_id)) scores.set(r.artisan_id, reviewStars(r.score));
  }
  return {
    artisans: artisans.map((a) => ({
      artisanId: a.artisan_id,
      name: a.artisan_name,
      chantierId: a.chantier_id,
      title: a.title,
      status: a.status,
      tradeCode: tradeCodes[a.project_id] ?? null,
      tradeLabel: a.trade_label,
      city: a.ville_nom,
      year: (a.closed_at ?? a.finished_at ?? a.created_at).slice(0, 4),
      photoUrl: a.photo_path ? (photos.get(a.photo_path) ?? null) : null,
      avatarUrl: avatarUrl(supabase, a.artisan_avatar_path),
      score: scores.get(a.artisan_id) ?? null,
    })),
  };
}

export type ArtisansView = Awaited<ReturnType<typeof loadArtisansView>>;

/** « Mon logement » et « Mes logements » (F-237, F-477) : les biens et ce qui s'y passe. */
export async function loadLogementView({ supabase }: Session) {
  const [{ data }, { data: chantierRows }] = await Promise.all([
    supabase.from("client_logements").select(LOGEMENT_COLUMNS),
    supabase.rpc("particulier_chantiers"),
  ]);
  const homes = sortHomes(data ?? []);
  const chantiers = chantierRows ?? [];
  return {
    homes,
    // Un seul bien : sa page n'affiche pas de liste, rien de plus à lire.
    jobs: homes.length > 1 ? await homeJobs(supabase, chantiers) : [],
    // Travaux réalisés et garanties en cours (F-269) : chantiers réceptionnés.
    works: homeWorks(chantiers),
  };
}

type ChantierRows = Database["public"]["Functions"]["particulier_chantiers"]["Returns"];

/** Demandes et chantiers du compte, chacun avec son bien (`particulier_logement_projects`). */
async function homeJobs(supabase: Client, chantiers: ChantierRows) {
  const [{ data: requests }, { data: links }] = await Promise.all([
    supabase.rpc("particulier_requests"),
    supabase.rpc("particulier_logement_projects"),
  ]);
  const homeOf = new Map((links ?? []).map((l) => [l.project_id, l.logement_id as string | null]));
  return [
    ...chantiers.map((c) => ({
      id: c.chantier_id,
      projectId: c.project_id,
      chantierId: c.chantier_id as string | null,
      chantierStatus: c.status as ChantierStatus | null,
      quoteStatus: c.quote_status as string | null,
      requestStatus: null as string | null,
      logementId: homeOf.get(c.project_id) ?? null,
      title: c.title,
      artisanName: c.artisan_name as string | null,
      statusLabel: fr.chantier.clientStatus[c.status],
    })),
    ...(requests ?? [])
      .filter((r) => !r.chantier_id)
      .map((r) => ({
        id: r.request_id,
        projectId: r.project_id,
        chantierId: null,
        chantierStatus: null,
        quoteStatus: null,
        requestStatus: r.status as string | null,
        logementId: homeOf.get(r.project_id) ?? null,
        title: r.summary ?? r.trade_label,
        artisanName: r.artisan_name as string | null,
        statusLabel: fr.myRequests.status[r.status],
      })),
  ];
}

export type LogementView = Awaited<ReturnType<typeof loadLogementView>>;

/** « Application MENAO » (F-237) : code à scanner et liens des magasins, une fois publiés. */
export async function loadAppView() {
  return {
    qr: qrSvg(`${env.NEXT_PUBLIC_SITE_URL}/application`),
    appStoreUrl: env.NEXT_PUBLIC_APP_STORE_URL ?? null,
    playStoreUrl: env.NEXT_PUBLIC_PLAY_STORE_URL ?? null,
  };
}

export type AppView = Awaited<ReturnType<typeof loadAppView>>;

/** « Aide et support » (F-237) : questions fréquentes des particuliers (CLIENT_FAQ). */
export async function loadHelpView() {
  const { trades } = await seoCatalog();
  return {
    trades,
    sections: Object.values(CLIENT_FAQ).map((section) => ({
      title: section.title,
      items: section.items.map((item) => ({ q: item.q, a: item.a })),
    })),
  };
}

export type HelpView = Awaited<ReturnType<typeof loadHelpView>>;

/** « Démarrer un chantier » (F-05) : les métiers du catalogue (mis en cache par le serveur). */
export async function loadNewRequestView({ supabase }: Session) {
  const [{ trades }, { data }] = await Promise.all([
    seoCatalog(),
    supabase.from("client_logements").select(LOGEMENT_COLUMNS),
  ]);
  // « Pour quel logement ? » (F-477) : seulement quand il y a un choix à faire.
  const homes = sortHomes(data ?? []);
  return {
    trades,
    homes:
      homes.length > 1
        ? homes.map((h) => ({ id: h.id, name: homeName(h), place: homePlaceLine(h) }))
        : [],
  };
}

export type NewRequestView = Awaited<ReturnType<typeof loadNewRequestView>>;

/** Ligne de `particulier_chantiers` pour un chantier du client. */
async function clientChantier(supabase: Client, id: string) {
  const data = await mustRead(() => supabase.rpc("particulier_chantiers", { p_chantier_id: id }));
  return data?.[0] ?? null;
}

/** Tranches du devis signé et date de chaque paiement reçu (vide avant la signature). */
function scheduleOf(
  quote: { id: string; status: string; payment_schedule: unknown } | null,
  payments: readonly { quote_id: string; kind: string; status: string; paid_at: string | null }[],
) {
  if (quote?.status !== "signe") return [];
  return scheduleStatus(
    (quote.payment_schedule ?? []) as {
      trigger: string;
      percent?: number;
      amount_cents?: number;
    }[],
    payments
      .filter((p) => p.quote_id === quote.id)
      .map((p) => ({ kind: p.kind, status: p.status, paidAt: p.paid_at })),
  );
}

/** Vue d'un chantier (F-12) : suivi et dossier, rien pour les autres comptes. */
export async function loadChantierView({ supabase }: Session, id: string) {
  const c = await clientChantier(supabase, id);
  if (!c) return { kind: "absent" as const };
  const [
    { data: updates },
    { data: quotes },
    { data: payments },
    { data: invoices },
    { data: reception },
    { data: review },
    { data: openTicket },
    { data: updateAuthors },
    { data: attestation },
    workSlots,
    { data: visitRows },
    { data: amendmentRows },
    { data: moneySummary },
  ] = await Promise.all([
    supabase
      .from("chantier_updates")
      .select("id, kind, message, storage_path, created_at")
      .eq("chantier_id", id),
    supabase
      .from("quotes")
      .select(
        "id, status, numero, sent_at, signed_at, valid_until, total_ttc_cents, payment_schedule, decennale:document->issuer->decennale, duration_days:document->terms->duration_days",
      )
      .eq("chantier_id", id)
      .neq("status", "brouillon")
      .order("version", { ascending: false })
      .limit(1),
    supabase
      .from("payments")
      .select("quote_id, kind, status, amount_cents, paid_at")
      .eq("chantier_id", id),
    supabase
      .from("invoices")
      .select("id, numero, kind, issued_on, avenant:document->amendment->number")
      .eq("chantier_id", id)
      .order("issued_on"),
    // F-25, F-26 : PV de réception.
    supabase
      .from("receptions")
      .select("id, numero, status, reserves, signed_at, lift_signaled_at, lift_message")
      .eq("chantier_id", id)
      .maybeSingle(),
    // F-28 : avis déjà laissé sur ce chantier.
    supabase.from("reviews").select("id").eq("chantier_id", id).maybeSingle(),
    // F-42 : signalement du client en cours sur ce chantier.
    supabase
      .from("tickets")
      .select("id")
      .eq("chantier_id", id)
      .eq("type", "litige")
      .neq("status", "resolu")
      .maybeSingle(),
    // Entrées d'un membre de l'équipe de l'artisan : « Prénom (Entreprise) » (ADR 0243).
    supabase.rpc("chantier_update_authors", { p_chantier_id: id }),
    // Attestation décennale vérifiée de l'artisan (F-269) : ouverte par une route à URL signée.
    supabase.rpc("chantier_decennale_attestation", { p_chantier_id: id }),
    // Jours de travaux à venir : « Prochaine intervention » (F-268).
    upcomingWorkSlots(supabase, [id]),
    // Photos prises par l'artisan pendant la visite (F-270, ADR 0466).
    supabase.from("visit_photos").select("storage_path").eq("chantier_id", id).order("created_at"),
    // Avenants envoyés (lot 112 F1, ADR 0488) : la base ne montre jamais les brouillons.
    supabase
      .from("quote_amendments")
      .select("id, quote_id, number, status, signed_at, payment_mode, total_ttc_cents")
      .eq("chantier_id", id)
      .neq("status", "brouillon")
      .order("number"),
    // Argent du chantier (F-297) : avenants, situations, vrai solde (app.quote_balance).
    supabase.rpc("chantier_money_summary", { p_chantier_id: id }),
  ]);
  const rows = updates ?? [];
  const summary = parseChantierMoneySummary(moneySummary);
  const visitPaths = (visitRows ?? []).map((r) => r.storage_path);
  const [photos, tradeCodes, visitUrls, pending, signedMoney] = await Promise.all([
    signedUrlMap(
      supabase,
      "chantier-photos",
      rows.map((u) => u.storage_path),
    ),
    // Métier écrit comme sur les cartes de l'accueil (« Électricité ») : check-up, ADR 0454.
    projectTradeCodes(supabase, [c.project_id]),
    signedUrlMap(supabase, "chantier-photos", visitPaths),
    // Avenants à signer : leur document (ce qui change, nouveau total).
    Promise.all(
      (amendmentRows ?? [])
        .filter((a) => a.status === "envoye")
        .map(async (a) => {
          const { data } = await supabase.rpc("amendment_document", { p_amendment_id: a.id });
          return parseAmendmentDocument(data);
        }),
    ),
    // Avenants signés avec un acompte ou un trop-perçu possible (lot 112 F2) : leur état.
    Promise.all(
      (amendmentRows ?? [])
        .filter(
          (a) => a.status === "signe" && (a.payment_mode === "acompte" || a.total_ttc_cents < 0),
        )
        .map(async (a) => {
          const { data } = await supabase.rpc("amendment_document", { p_amendment_id: a.id });
          return parseAmendmentDocument(data);
        }),
    ),
  ]);
  return {
    kind: "chantier" as const,
    c,
    tradeCode: tradeCodes[c.project_id] ?? null,
    updates: rows,
    photoUrls: record(photos),
    quote: quotes?.[0] ?? null,
    payments: payments ?? [],
    // Échéancier daté (lot 107), même calcul que la fiche de l'artisan (scheduleStatus).
    schedule: scheduleOf(quotes?.[0] ?? null, payments ?? []),
    /** Argent du chantier lu en base (F-297) : null sans devis signé. */
    money: summary ? chantierPayments(summary) : null,
    /** Retenue de garantie (lot 114) : réserve possible tant qu'elle n'est pas payée. */
    retention: summary?.retention ?? null,
    invoices: invoices ?? [],
    reception: reception ?? null,
    reviewed: review !== null,
    openTicketId: openTicket?.id ?? null,
    updateAuthors: updateAuthors ?? null,
    artisanAvatarUrl: avatarUrl(supabase, c.artisan_avatar_path),
    decennaleAttestation: (attestation ?? []).length > 0,
    workSlots: workSlots[id] ?? [],
    visitPhotoUrls: visitPaths.flatMap((path) => {
      const url = visitUrls.get(path);
      return url ? [url] : [];
    }),
    amendmentsToSign: pending.filter((a): a is AmendmentView => a !== null),
    /** Avenants signés avec un acompte à payer ou un trop-perçu (lot 112 F2). */
    amendmentsMoney: signedMoney.filter(
      (a): a is AmendmentView => a !== null && (a.deposit !== null || a.refund !== null),
    ),
    /** Avenants signés : documents du dossier. */
    signedAmendments: (amendmentRows ?? []).filter((a) => a.status === "signe"),
  };
}

export type ChantierView = Awaited<ReturnType<typeof loadChantierView>>;

/** Devis reçu (F-21) : contenu figé à l'envoi, acompte, facture d'acompte, version suivante. */
export async function loadQuoteView({ supabase }: Session, id: string) {
  const [document, quote, { data: deposit }, { data: invoice }] = await Promise.all([
    mustRead(() => supabase.rpc("quote_document", { p_quote_id: id })),
    mustRead(() =>
      supabase
        .from("quotes")
        .select("id, chantier_id, status, valid_until, client_message, signed_at")
        .eq("id", id)
        .maybeSingle(),
    ),
    supabase
      .from("payments")
      .select("status, amount_cents, paid_at")
      .eq("quote_id", id)
      .eq("kind", "acompte")
      .in("status", ["en_attente", "en_cours", "paye"])
      .maybeSingle(),
    supabase
      .from("invoices")
      .select("id, numero")
      .eq("quote_id", id)
      .eq("kind", "acompte")
      .maybeSingle(),
  ]);
  if (!document || !quote || quote.status === "brouillon") return { kind: "absent" as const };
  const doc = document as unknown as QuoteDocument;
  const data = quotePdfData(doc);
  const [{ data: newer }, logoUrl, { data: attestation }] = await Promise.all([
    quote.status === "remplace"
      ? supabase
          .from("quotes")
          .select("id")
          .eq("supersedes_id", id)
          .neq("status", "brouillon")
          .maybeSingle()
      : Promise.resolve({ data: null }),
    documentLogoUrl(supabase, doc.issuer.logo_path),
    // Attestation décennale vérifiée, consultable dès le devis (F-270, ADR 0466).
    supabase.rpc("chantier_decennale_attestation", { p_chantier_id: quote.chantier_id }),
  ]);
  return {
    kind: "quote" as const,
    quote,
    data,
    model: quoteDocumentModel(data),
    deposit: deposit ?? null,
    invoice: invoice ?? null,
    newerId: newer?.id ?? null,
    logoUrl,
    decennaleAttestation: (attestation ?? []).length > 0,
  };
}

export type QuoteView = Awaited<ReturnType<typeof loadQuoteView>>;

/** Conversation du client avec l'artisan de son chantier (F-40). */
export async function loadConversationView({ supabase }: Session, id: string) {
  const [c, page, block, { data: quotes }] = await Promise.all([
    clientChantier(supabase, id),
    loadConversation(supabase, id),
    loadConversationBlock(supabase, id),
    // Le devis dans le fil (F-237) : dernière version envoyée.
    supabase
      .from("quotes")
      .select("id, numero, status, sent_at, valid_until, total_ttc_cents")
      .eq("chantier_id", id)
      .in("status", ["envoye", "signe"])
      .order("version", { ascending: false })
      .limit(1),
  ]);
  if (!c) return { kind: "absent" as const };
  const quote = quotes?.[0];
  const tradeCodes = await projectTradeCodes(supabase, [c.project_id]);
  return {
    kind: "conversation" as const,
    tradeCode: tradeCodes[c.project_id] ?? null,
    tradeLabel: c.trade_label,
    quote:
      quote?.numero && quote.sent_at
        ? {
            id: quote.id,
            numero: quote.numero,
            signed: quote.status === "signe",
            at: quote.sent_at,
            day: dayLabel(quote.sent_at, new Date()),
            validUntil: quote.valid_until,
            totalCents: quote.total_ttc_cents,
          }
        : null,
    title: c.title,
    artisanName: c.artisan_name,
    avatar: avatarUrl(supabase, c.artisan_avatar_path),
    lock: conversationLock(c.status, block),
    block,
    messages: page.messages as ConversationMessage[],
    hasOlder: page.hasOlder,
  };
}

export type ConversationView = Awaited<ReturnType<typeof loadConversationView>>;

/** Avis du client (F-28) : possible dès le PV signé, un avis par chantier. */
export async function loadReviewView({ supabase }: Session, id: string) {
  const [c, { data: reception }, { data: review }] = await Promise.all([
    clientChantier(supabase, id),
    supabase.from("receptions").select("status").eq("chantier_id", id).maybeSingle(),
    supabase.from("reviews").select("id").eq("chantier_id", id).maybeSingle(),
  ]);
  if (!c) return { kind: "absent" as const };
  const receptionSigned = reception?.status === "signe";
  if (!review && !canReview({ receptionSigned, hasReview: false })) {
    return { kind: "redirect" as const, to: `/mon-espace/chantiers/${id}` };
  }
  // « Voir la fiche » mène à la fiche publique (P2-51), pas à une ancienne page de recherche.
  const { data: page } = await supabase
    .rpc("public_artisan_pages")
    .eq("artisan_id", c.artisan_id)
    .maybeSingle();
  return {
    kind: "review" as const,
    artisanSlug: page?.slug ?? null,
    reviewed: review !== null,
    closed: c.status === "cloture",
    artisanName: c.artisan_name,
    artisanId: c.artisan_id,
    projectId: c.project_id,
    tradeLabel: c.trade_label,
    artisanAvatarUrl: avatarUrl(supabase, c.artisan_avatar_path),
  };
}

export type ReviewView = Awaited<ReturnType<typeof loadReviewView>>;

/** « Signaler un problème » (F-42) ; un signalement déjà ouvert se suit à la place. */
export async function loadReportView({ supabase }: Session, id: string) {
  const [c, { data: open }] = await Promise.all([
    clientChantier(supabase, id),
    supabase
      .from("tickets")
      .select("id")
      .eq("chantier_id", id)
      .eq("type", "litige")
      .neq("status", "resolu")
      .maybeSingle(),
  ]);
  if (!c) return { kind: "absent" as const };
  if (open) return { kind: "open" as const, ticketId: open.id };
  return { kind: "report" as const, title: c.title, status: c.status as ChantierStatus };
}

export type ReportView = Awaited<ReturnType<typeof loadReportView>>;

/** Écrans de l'espace client et leur vue ; ceux à identifiant reçoivent `id`. */
export type ClientViews = {
  accueil: HomeView;
  messages: MessagesView;
  documents: DocumentsView;
  inviter: InviteView;
  "nouvelle-demande": NewRequestView;
  artisans: ArtisansView;
  logement: LogementView;
  aide: HelpView;
  application: AppView;
  chantier: ChantierView;
  devis: QuoteView;
  conversation: ConversationView;
  avis: ReviewView;
  signalement: ReportView;
};

export type ClientViewKind = keyof ClientViews;

/** Écrans sans identifiant. */
export const CLIENT_MENU_VIEWS = new Set<ClientViewKind>([
  "accueil",
  "messages",
  "documents",
  "inviter",
  "nouvelle-demande",
  "artisans",
  "logement",
  "aide",
  "application",
]);

/** Vues à identifiant (fiches). */
export const CLIENT_FICHES = new Set<ClientViewKind>([
  "chantier",
  "devis",
  "conversation",
  "avis",
  "signalement",
]);

/** Lecture d'une vue, avec les mêmes droits que sa page. */
export function loadClientView<K extends ClientViewKind>(
  session: Session,
  kind: K,
  id: string | undefined,
): Promise<ClientViews[K]> {
  const views: { [Kind in ClientViewKind]: () => Promise<ClientViews[Kind]> } = {
    accueil: () => loadHomeView(session),
    messages: () => loadMessagesView(session),
    documents: () => loadDocumentsView(session),
    inviter: () => loadInviteView(session),
    "nouvelle-demande": () => loadNewRequestView(session),
    artisans: () => loadArtisansView(session),
    logement: () => loadLogementView(session),
    aide: () => loadHelpView(),
    application: () => loadAppView(),
    chantier: () => loadChantierView(session, id ?? ""),
    devis: () => loadQuoteView(session, id ?? ""),
    conversation: () => loadConversationView(session, id ?? ""),
    avis: () => loadReviewView(session, id ?? ""),
    signalement: () => loadReportView(session, id ?? ""),
  };
  return views[kind]();
}
