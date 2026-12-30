import "server-only";
import {
  MENAO_ROLES,
  activityKinds,
  parseActivityCategory,
  partnerLinks,
  teamRightsFrom,
  type MenaoRole,
  type TeamRights,
} from "@menao/core";
import type { StaffMember } from "@/components/admin/staff-team";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";
import { toLaunchCategory } from "@/lib/launch/board";
import { qrSvg } from "@/lib/qr";
import { AI_PERIODS, getAiSummary, parseAiPeriod } from "../ai";
import { AUDIT_FILTERS, auditCounts, listAudit, parseAuditFilter } from "../audit";
import { readControlTower } from "../control-tower";
import { readJobSizeStats } from "../job-size";
import { parsePage } from "../follow-up";
import {
  getLaunchMember,
  getLaunchTask,
  listLaunchAccounts,
  listLaunchMembers,
  listLaunchMemberTasks,
  listLaunchTeamTasks,
} from "../launch";
import { getLaunchCoverage, getLaunchFigures, listAcquisitionCodes } from "../launch-figures";
import { parseLeadMonth, recentMonths } from "../lead-targets";
import { WEBHOOK_FILTERS, listWebhookEvents, parseWebhookFilter, webhookCounts } from "../money";
import { ACTIVITY_MAX_PAGES, getActivityPage, getNewArtisans, getOverview } from "../overview";
import { getAdminPace } from "../pace";
import { getReferences } from "../references";
import { getSettingsPage } from "../settings";
import type { AdminLoader, AdminSpace } from "./types";

/**
 * Vues du groupe « pilotage » de l'administration (navigation sans serveur, ADR 0419) : lancement
 * (planning, tableau d'un membre, chiffres, codes de suivi, rythme, tâches), réglages, listes,
 * suivi technique, activité et journal d'audit. Mêmes lectures que les anciennes pages ; seul ce
 * que l'écran affiche part au navigateur. Une fiche introuvable vaut `null`.
 */

/** Lien d'inscription d'un code de suivi et son QR code (calculés ici, comme avant). */
function codeLink(code: string) {
  const link = partnerLinks(env.NEXT_PUBLIC_SITE_URL, code).pros;
  return { link, qr: qrSvg(link) };
}

/** Lancement, onglet « Planning » (F-66, ADR 0208) : membres, tâches et comptes reliables. */
async function loadLaunch({ supabase, userId }: AdminSpace) {
  const [members, tasks, accounts] = await Promise.all([
    listLaunchMembers(supabase),
    listLaunchTeamTasks(supabase),
    listLaunchAccounts(supabase),
  ]);
  // « Mon planning » : le membre actif relié au compte connecté.
  const meId = members.find((m) => m.active && m.user_id === userId)?.id ?? null;
  return { meId, members, tasks, accounts };
}

/** Tableau d'un membre (F-66, ADR 0208), ses résultats et ses codes de suivi (ADR 0209). */
async function loadLaunchMember({ supabase }: AdminSpace, id: string) {
  const [member, tasks, accounts, figures, codes] = await Promise.all([
    getLaunchMember(supabase, id),
    listLaunchMemberTasks(supabase, id),
    listLaunchAccounts(supabase),
    getLaunchFigures(supabase),
    listAcquisitionCodes(supabase),
  ]);
  if (!member) return null;
  return {
    member,
    tasks,
    accounts,
    // Jour des chiffres (base) ; sans chiffres, l'écran prend le jour à Paris.
    today: figures?.today ?? null,
    // Chiffres du membre (membres actifs seulement) et cibles ; null : chiffres indisponibles.
    figures: figures
      ? {
          targets: figures.targets,
          results: figures.members.find((row) => row.member_id === member.id) ?? null,
        }
      : null,
    codes: codes
      .filter((code) => code.member_id === member.id)
      .map((code) => ({
        id: code.id,
        code: code.code,
        libelle: code.libelle,
        canal: code.canal,
        inscrits: code.inscrits,
        valides: code.valides,
        active: code.active,
      })),
  };
}

/** Chiffres du lancement (lot 2, ADR 0209), avec l'heure de lecture (« Mis à jour à… »). */
async function loadLaunchFigures({ supabase }: AdminSpace) {
  const [figures, coverage] = await Promise.all([
    getLaunchFigures(supabase),
    getLaunchCoverage(supabase),
  ]);
  return { renderedAt: new Date().toISOString(), figures, coverage };
}

/** Codes de suivi /p/<code> (lot 2, ADR 0209) et membres actifs (responsable d'un code). */
async function loadLaunchCodes({ supabase }: AdminSpace) {
  const [codes, members] = await Promise.all([
    listAcquisitionCodes(supabase),
    listLaunchMembers(supabase),
  ]);
  return {
    codes: codes.map((code) => ({
      id: code.id,
      code: code.code,
      libelle: code.libelle,
      canal: code.canal,
      member_nom: code.member_nom,
      inscrits: code.inscrits,
      valides: code.valides,
      active: code.active,
      ...codeLink(code.code),
    })),
    members: members.filter((m) => m.active).map((m) => ({ id: m.id, nom: m.nom })),
  };
}

/** Modification d'un code de suivi : le code, son lien, et les membres proposés. */
async function loadLaunchCode({ supabase }: AdminSpace, id: string) {
  const [codes, members] = await Promise.all([
    listAcquisitionCodes(supabase),
    listLaunchMembers(supabase),
  ]);
  const code = codes.find((row) => row.id === id);
  if (!code) return null;
  return {
    code: {
      id: code.id,
      code: code.code,
      libelle: code.libelle,
      canal: code.canal,
      member_id: code.member_id,
      active: code.active,
    },
    ...codeLink(code.code),
    // Membres actifs, et le responsable actuel même s'il n'est plus actif.
    members: members
      .filter((m) => m.active || m.id === code.member_id)
      .map((m) => ({ id: m.id, nom: m.nom })),
  };
}

/** Rythme du lancement (F-184, ADR 0381) : objectif commun, conseillers, chiffres. */
async function loadLaunchPace({ supabase }: AdminSpace) {
  const [pace, figures] = await Promise.all([getAdminPace(supabase), getLaunchFigures(supabase)]);
  return { pace, figures };
}

/** Réglages du rythme (F-184, ADR 0381). */
async function loadLaunchPaceSettings({ supabase }: AdminSpace) {
  return { pace: await getAdminPace(supabase) };
}

/** Création ou modification d'une tâche de lancement (F-66, ADR 0208). */
async function loadLaunchTask({ supabase }: AdminSpace, id: string | null) {
  const [members, task] = await Promise.all([
    listLaunchMembers(supabase),
    id ? getLaunchTask(supabase, id) : Promise.resolve(null),
  ]);
  if (id && !task) return null;
  return {
    members: members.map((m) => ({ id: m.id, nom: m.nom })),
    task: task ? { ...task, categorie: toLaunchCategory(task.categorie) } : null,
  };
}

/** Réglages (F-133, ADR 0284) : tous les réglages et la dernière modification de chacun. */
async function loadSettings({ supabase }: AdminSpace) {
  const s = await getSettingsPage(supabase);
  return {
    ratingsVisible: s.ratingsVisible,
    leadsTarget: s.leadsTarget,
    requestsOpening: s.requestsOpening,
    reception: s.reception,
    help: s.help,
    partners: s.partners,
    commercials: s.commercials,
    launch: s.launch,
    changes: s.changes,
    testCodes: s.testCodes.map((code) => ({
      id: code.id,
      code: code.code,
      expiresOn: formatDay(code.expires_at),
      expired: code.expired,
      uses: code.uses,
      max_uses: code.max_uses,
      disabled: code.disabled_at !== null,
      createdBy: code.createdBy,
    })),
    testAccounts: s.testAccounts.map((account) => ({
      ...account,
      createdOn: formatDay(account.created_at),
    })),
  };
}

/** Réglages, onglet « Équipe MENAO » (F-133, ADR 0284) : membres et droits de chaque rôle (ADR 0640). */
async function loadStaff({ supabase, userId }: AdminSpace) {
  const [{ data, error }, { data: rows }] = await Promise.all([
    supabase.rpc("admin_staff_members"),
    supabase.from("team_rights").select("role, key, level"),
  ]);
  const rights = Object.fromEntries(
    MENAO_ROLES.map((role) => [
      role,
      teamRightsFrom(
        role,
        (rows ?? []).filter((row) => row.role === role),
      ),
    ]),
  ) as Record<MenaoRole, TeamRights>;
  return { members: (data ?? []) as StaffMember[], rights, error: Boolean(error), me: userId };
}

/** Listes de métiers, travaux et pièces (F-57, ADR 0052), et le réglage des notes clients. */
async function loadReferences({ supabase }: AdminSpace) {
  const [refs, { data: ratingsSetting }] = await Promise.all([
    getReferences(supabase),
    supabase
      .from("platform_settings")
      .select("value")
      .eq("key", "client_ratings_visible")
      .maybeSingle(),
  ]);
  return { refs, ratingsVisible: ratingsSetting?.value === true };
}

/** Notifications Stripe et DocuSeal (ADR 0051, 0283) : file (`?file=`) et page. */
async function loadWebhooks({ supabase }: AdminSpace, search: Readonly<Record<string, string>>) {
  const filter = parseWebhookFilter(search.file);
  const page = parsePage(search.page);
  const [{ rows, total }, counts] = await Promise.all([
    listWebhookEvents(supabase, { filter, page }),
    webhookCounts(supabase),
  ]);
  return {
    filter,
    filters: WEBHOOK_FILTERS,
    page,
    total,
    counts,
    rows: rows.map((row) => ({
      event_id: row.event_id,
      type: row.type,
      source: row.source,
      received_at: row.received_at,
      etat: row.etat,
      failed_at: row.failed_at,
      failures: row.failures,
      last_error: row.last_error,
    })),
  };
}

/**
 * Entreprises reliées à la plateforme agréée SUPER PDP (lot 120, F-313, ADR 0504) : état,
 * dernière relève, dernière erreur (code court, sans donnée personnelle), statuts à renvoyer.
 */
async function loadEInvoices({ supabase }: AdminSpace) {
  // Factures envoyées aux clients pros (lot 122) : envois bloqués, refus, sans nouvelles.
  const [{ data }, { data: emissions }] = await Promise.all([
    supabase.rpc("admin_einvoice_connections"),
    supabase.rpc("admin_einvoice_emissions"),
  ]);
  return { rows: data ?? [], emissions: emissions ?? [] };
}

/** Suivi de l'IA (ADR 0052) sur la période choisie (`?periode=`). */
async function loadAi({ supabase }: AdminSpace, search: Readonly<Record<string, string>>) {
  const period = parseAiPeriod(search.periode);
  return { period, periods: AI_PERIODS, summary: await getAiSummary(supabase, period) };
}

/** Toute l'activité (ADR 0146) : catégorie (`?categorie=`) et page, 100 pages au plus. */
async function loadActivity(
  { supabase, role }: AdminSpace,
  search: Readonly<Record<string, string>>,
) {
  const category = parseActivityCategory(search.categorie);
  const page = Math.min(parsePage(search.page), ACTIVITY_MAX_PAGES);
  const direction = role === "admin";
  const [{ items, hasNext }, overview, newArtisans] = await Promise.all([
    getActivityPage(supabase, { page, kinds: activityKinds(category) }),
    direction ? getOverview(supabase) : null,
    direction ? getNewArtisans(supabase) : null,
  ]);
  const figures = direction ? { overview, newArtisans } : null;
  return { category, page, maxPages: ACTIVITY_MAX_PAGES, items, hasNext, figures };
}

// Journal d'audit (spec §13, ADR 0052) : fiche reliée et précision lisible de chaque entrée.
const t = fr.admin.journal;

const LINKS: Record<string, (id: string | null) => string | null> = {
  artisan: (id) => (id ? `/admin/artisans/${id}` : null),
  ticket: (id) => (id ? `/admin/tickets/${id}` : null),
  chantier: (id) => (id ? `/admin/chantiers/${id}` : null),
  personne: (id) => (id ? `/admin/personnes/${id}` : null),
  partenaire: (id) => (id ? `/admin/partenaires/${id}` : null),
  commercial: (id) => (id ? `/admin/commerciaux/${id}` : null),
  listes: () => "/admin/referentiels",
};

const value = (data: unknown, key: string) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const v = (data as Record<string, unknown>)[key];
  return typeof v === "string" && v.trim() ? v : null;
};

/** Précision lisible d'une entrée : liste et code, type de document, décision, motif ou message. */
function detail(row: { action: string; target_type: string; data: unknown }): string | null {
  const d = row.data;
  if (row.action.startsWith("referentiel.")) {
    const sens = value(d, "sens");
    return [
      t.kinds[row.target_type] ?? row.target_type,
      value(d, "code"),
      value(d, "avant") && t.details.before(value(d, "avant") ?? ""),
      sens === "haut" ? t.details.up : sens === "bas" ? t.details.down : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const docType = value(d, "type");
  const decision = value(d, "decision");
  const motif = value(d, "motif");
  const message = value(d, "message");
  return (
    [
      row.action.startsWith("document.") && docType
        ? (fr.pro.onboarding.documents.types[
            docType as keyof typeof fr.pro.onboarding.documents.types
          ] ?? docType)
        : null,
      decision
        ? (fr.admin.tickets.dispute.outcomes[
            decision as keyof typeof fr.admin.tickets.dispute.outcomes
          ] ?? decision)
        : null,
      motif && t.details.motif(motif),
      message && t.details.message(message),
    ]
      .filter(Boolean)
      .join(" · ") || null
  );
}

/**
 * Journal d'audit : file (`?file=`), recherche (`?q=`) et page. Le détail brut des entrées
 * (`data`) reste ici : seule sa précision lisible part au navigateur.
 */
async function loadJournal({ supabase }: AdminSpace, search: Readonly<Record<string, string>>) {
  const filter = parseAuditFilter(search.file);
  const query = search.q?.trim() || null;
  const page = parsePage(search.page);
  const [{ rows, total }, counts] = await Promise.all([
    listAudit(supabase, { filter, query, page }),
    auditCounts(supabase, query),
  ]);
  return {
    filter,
    filters: AUDIT_FILTERS,
    query,
    page,
    total,
    counts,
    rows: rows.map((row) => ({
      log_id: row.log_id,
      created_at: row.created_at,
      action: row.action,
      note: detail(row),
      link: LINKS[row.lien_type]?.(row.lien_id) ?? null,
      cible: row.cible,
      automatique: row.automatique,
      acteur: row.acteur,
    })),
  };
}

/**
 * Tour de contrôle des demandes (F-221, ADR 0420) : chiffres du mois tels que la base les donne.
 * Les cases, les retards, le budget conseillé et les actions du jour sont calculés par l'écran
 * (`buildTower`, packages/core). Null si la tour est indisponible.
 */
async function loadTower({ supabase }: AdminSpace, search: Record<string, string>) {
  const [tower, jobSize] = await Promise.all([
    readControlTower(supabase, parseLeadMonth(search.mois)),
    // Taille des demandes (F-334, ADR 0517) : sur les 30 derniers jours, quel que soit le mois.
    readJobSizeStats(supabase),
  ]);
  if (!tower) return null;
  const { input, sync } = tower;
  const current = input.month === `${input.today.slice(0, 7)}-01`;
  return {
    input,
    sync,
    jobSize,
    months: recentMonths(input.today),
    monthParam: current ? null : input.month.slice(0, 7),
    siteUrl: env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, ""),
  };
}

/** Vues du groupe « pilotage » de l'administration (navigation sans serveur, ADR 0419). */
export const pilotageLoaders = {
  lancement: (space) => loadLaunch(space),
  "lancement-chiffres": (space) => loadLaunchFigures(space),
  "lancement-codes": (space) => loadLaunchCodes(space),
  "lancement-codes-fiche": async (space, { id }) => (id ? loadLaunchCode(space, id) : null),
  "lancement-rythme": (space) => loadLaunchPace(space),
  "lancement-rythme-reglages": (space) => loadLaunchPaceSettings(space),
  "lancement-taches-nouvelle": (space) => loadLaunchTask(space, null),
  "lancement-taches-fiche": async (space, { id }) => (id ? loadLaunchTask(space, id) : null),
  "lancement-fiche": async (space, { id }) => (id ? loadLaunchMember(space, id) : null),
  "tour-de-controle": (space, { search }) => loadTower(space, search),
  reglages: (space) => loadSettings(space),
  "reglages-equipe": (space) => loadStaff(space),
  referentiels: (space) => loadReferences(space),
  technique: (space, { search }) => loadAi(space, search),
  "technique-notifications": (space, { search }) => loadWebhooks(space, search),
  "technique-factures": (space) => loadEInvoices(space),
  activite: (space, { search }) => loadActivity(space, search),
  journal: (space, { search }) => loadJournal(space, search),
} satisfies Record<string, AdminLoader>;
