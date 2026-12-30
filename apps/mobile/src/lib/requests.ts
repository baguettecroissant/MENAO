import { joinNames, remainingSlots, roleFromAppMetadata, type RequestStatus } from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import {
  encodeLotSelection,
  lotSelectionSchema,
  parseArtisanProfile,
  phoneCodeSchema,
  requestFormSchema,
  requestLastNameSchema,
  type LotSelection,
  type ArtisanProfile,
  type SignIn,
  type SignUp,
} from "@menao/validation";
import { fr } from "@/i18n/fr";
import { signIn, signUpParticulier } from "./auth";
import { requestConfirmUrl } from "./env";
import { kv } from "./kv";
import { loadChantierProjects, matchArtisans, publicUrl, type MatchedArtisan } from "./project";
import { supabase } from "./supabase";

/** Demande commencée sans compte : reprise à la prochaine connexion dans l'application. */
const PENDING_KEY = "menao.demande-en-attente";
type Pending = { projectId: string; artisanIds: string[]; lots?: LotSelection; token: string };

/**
 * Paramètres de l'écran d'envoi : artisans choisis et, dans un chantier à plusieurs métiers, ceux
 * des autres métiers (« <lot>.<artisan> », ADR 0170), comme l'adresse de la page d'envoi du site.
 */
export function sendScreenParams(projectId: string, artisanIds: string[], lots: LotSelection = []) {
  return {
    id: projectId,
    artisans: artisanIds.join(","),
    lots: encodeLotSelection(lots).join(","),
  };
}

/** Message d'une erreur SQL : ceux des règles métier (code 22023) sont rédigés pour l'utilisateur. */
function sqlError(error: { code?: string; message: string }): string {
  return error.code === "22023" ? error.message : fr.errors.generic;
}

export type ProjectRequests = {
  requested: Set<string>;
  /** Statut et nom de chaque artisan sollicité (demande directe, ADR 0198). */
  sentTo: Map<string, { status: RequestStatus; name: string }>;
  slots: number;
  pendingNames: string[];
};

/** Demandes déjà envoyées pour ce projet et places restantes (3 artisans au plus, F-11). */
export async function loadProjectRequests(projectId: string): Promise<ProjectRequests> {
  const { data } = await supabase.rpc("particulier_requests");
  const rows = (data ?? []).filter((r) => r.project_id === projectId);
  return {
    requested: new Set(rows.map((r) => r.artisan_id)),
    sentTo: new Map(rows.map((r) => [r.artisan_id, { status: r.status, name: r.artisan_name }])),
    slots: remainingSlots(rows.map((r) => r.status)),
    pendingNames: rows
      .filter((r) => r.status === "envoyee" || r.status === "acceptee")
      .map((r) => r.artisan_name),
  };
}

export type PublicReview = {
  id: string;
  author: string;
  createdAt: string;
  experienceOn: string | null;
  score: number;
  comment: string;
  reply: string | null;
};

export type ArtisanPage = {
  profile: ArtisanProfile;
  avatarUrl: string | null;
  photoUrls: string[];
  reviews: PublicReview[];
};

/** Fiche publique d'un artisan et ses derniers avis publiés (F-10, F-28). */
export async function loadArtisanPage(artisanId: string): Promise<ArtisanPage | null> {
  const [{ data }, { data: reviews }] = await Promise.all([
    supabase.rpc("artisan_public_profile", { p_artisan_id: artisanId }),
    supabase.rpc("artisan_public_reviews", { p_artisan_id: artisanId, p_limit: 20 }),
  ]);
  const profile = parseArtisanProfile(data);
  if (!profile) return null;
  return {
    profile,
    avatarUrl: profile.avatar_path ? publicUrl("avatars", profile.avatar_path) : null,
    photoUrls: profile.photos.map((path) => publicUrl("portfolio", path)),
    reviews: (reviews ?? []).map((row) => ({
      id: row.review_id,
      author: row.author_name,
      createdAt: row.created_at,
      experienceOn: row.experience_on,
      score: row.score,
      comment: row.comment,
      reply: row.reply,
    })),
  };
}

export type SendContext = {
  artisans: MatchedArtisan[];
  /** Artisans des autres métiers du chantier, envoyés en même temps (ADR 0170). */
  lots: { projectId: string; trade: string; artisans: MatchedArtisan[] }[];
  names: string;
  email: string;
  phone: string;
  /**
   * Nom du compte : vide après l'inscription allégée (F-244), demandé alors avec la demande (il
   * figure sur les devis).
   */
  lastName: string;
  /** Message déjà écrit pour un autre métier du même chantier (ADR 0168), repris. */
  message: string;
};

/**
 * Artisans choisis encore joignables pour ce projet (proposés par la base et pas encore
 * sollicités), avec les coordonnées du compte. Null si aucun ne reste.
 */
export async function loadSendContext(
  projectId: string,
  artisanIds: string[],
  lots: LotSelection = [],
): Promise<SendContext | null> {
  const lotIds = lots.map((lot) => lot.projectId);
  const [{ data: session }, matches, { data: sent }, { data: lotRows }] = await Promise.all([
    supabase.auth.getSession(),
    artisanIds.length ? matchArtisans(projectId, 20) : Promise.resolve([]),
    supabase
      .from("requests")
      .select("project_id, artisan_id")
      .in("project_id", [projectId, ...lotIds]),
    lotIds.length
      ? supabase
          .from("projects")
          .select("id, trades(label)")
          .in("id", lotIds)
          .eq("parent_project_id", projectId)
      : Promise.resolve({ data: [] }),
  ]);
  const already = new Set((sent ?? []).map((r) => `${r.project_id}:${r.artisan_id}`));
  const pick = (id: string, ids: string[], found: MatchedArtisan[] | null) =>
    (found ?? []).filter((m) => ids.includes(m.id) && !already.has(`${id}:${m.id}`));
  const artisans = pick(projectId, artisanIds, matches);
  const lotChoices = (
    await Promise.all(
      lots.map(async (lot) => {
        const row = (lotRows ?? []).find((r) => r.id === lot.projectId);
        if (!row) return null;
        const chosen = pick(row.id, lot.artisanIds, await matchArtisans(row.id, 20));
        return chosen.length
          ? { projectId: row.id, trade: row.trades?.label ?? "", artisans: chosen }
          : null;
      }),
    )
  ).filter((lot) => lot !== null);
  const user = session.session?.user;
  if ((!artisans.length && !lotChoices.length) || !user) return null;
  const [{ data: profile }, chantier] = await Promise.all([
    supabase.from("profiles").select("phone, last_name").eq("user_id", user.id).maybeSingle(),
    loadChantierProjects(projectId),
  ]);
  const { data: last } =
    chantier && chantier.projects.length > 1
      ? await supabase
          .from("requests")
          .select("message")
          .in(
            "project_id",
            chantier.projects.map((p) => p.id),
          )
          .not("message", "is", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : { data: null };
  return {
    artisans,
    lots: lotChoices,
    names: joinNames([
      ...new Set([...artisans, ...lotChoices.flatMap((lot) => lot.artisans)].map((a) => a.name)),
    ]),
    email: user.email ?? "",
    phone: profile?.phone ?? "",
    lastName: profile?.last_name ?? "",
    message: last?.message ?? "",
  };
}

/** Jeton qui rattachera le projet de la session anonyme au compte (ADR 0012). */
async function createTransfer(projectId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("create_project_transfer", {
    p_project_id: projectId,
  });
  return error || !data ? null : data;
}

/**
 * Inscription au moment de la demande (F-08), comme sur le site : jeton de transfert, puis
 * inscription. Le lien de confirmation ouvre la page d'envoi du site ; la demande reste aussi
 * en attente ici, reprise à la connexion. Renvoie le message d'erreur, ou null.
 */
export async function signUpForRequest(
  projectId: string,
  artisanIds: string[],
  input: SignUp,
  lots: LotSelection = [],
): Promise<string | null> {
  const token = await createTransfer(projectId);
  if (!token) return fr.request.transferError;
  const error = await signUpParticulier(
    input,
    requestConfirmUrl(projectId, artisanIds, token, lots),
  );
  if (error) return error;
  const pending: Pending = { projectId, artisanIds, lots, token };
  await kv.set(PENDING_KEY, JSON.stringify(pending));
  return null;
}

/**
 * « Continuer avec Google / Apple » au moment de la demande (ADR 0108) : comme pour l'inscription
 * par e-mail, le jeton de transfert est gardé ; la demande est reprise après la connexion (et la
 * finalisation d'un nouveau compte) par resumePendingRequest. Renvoie le message d'erreur, ou null.
 */
export async function prepareProviderSignIn(
  projectId: string,
  artisanIds: string[],
  lots: LotSelection = [],
): Promise<string | null> {
  const token = await createTransfer(projectId);
  if (!token) return fr.request.transferError;
  const pending: Pending = { projectId, artisanIds, lots, token };
  await kv.set(PENDING_KEY, JSON.stringify(pending));
  return null;
}

/**
 * Connexion au moment de la demande : le projet de la session anonyme est rattaché au compte
 * (jeton créé avant la connexion, puis `claim_project`). Renvoie le message d'erreur, ou null.
 */
export async function signInForRequest(projectId: string, input: SignIn): Promise<string | null> {
  const pending = await readPending();
  const token = pending?.projectId === projectId ? pending.token : await createTransfer(projectId);
  if (!token) return fr.request.transferError;
  const { error, user } = await signIn(input);
  if (error || !user) return error ?? fr.errors.generic;
  if (roleFromAppMetadata(user.app_metadata) !== "particulier") return fr.request.notParticulier;
  await kv.remove(PENDING_KEY);
  const { error: claimError } = await supabase.rpc("claim_project", { p_token: token });
  // Déjà rattaché (lien de confirmation ouvert sur le site) : le projet est accessible, on continue.
  if (claimError) {
    const { data: project } = await supabase
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .maybeSingle();
    if (!project) return fr.request.transferError;
  }
  return null;
}

async function readPending(): Promise<Pending | null> {
  const raw = await kv.get(PENDING_KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Pending;
    const lots = lotSelectionSchema.safeParse(encodeLotSelection(value.lots ?? []));
    return value.projectId && value.token && Array.isArray(value.artisanIds)
      ? { ...value, lots: lots.success ? lots.data : [] }
      : null;
  } catch {
    return null;
  }
}

/**
 * Après une connexion depuis l'onglet Compte : une demande commencée sans compte est reprise
 * (projet rattaché au compte). Renvoie le projet et les artisans, ou null.
 */
export async function resumePendingRequest(): Promise<Omit<Pending, "token"> | null> {
  const pending = await readPending();
  if (!pending) return null;
  await kv.remove(PENDING_KEY);
  await supabase.rpc("claim_project", { p_token: pending.token });
  const { data: project } = await supabase
    .from("projects")
    .select("id")
    .eq("id", pending.projectId)
    .maybeSingle();
  return project
    ? { projectId: pending.projectId, artisanIds: pending.artisanIds, lots: pending.lots ?? [] }
    : null;
}

export type RequestValues = {
  message: string;
  phone: string;
  callbackMode: "des_que_possible" | "plage";
  callbackFrom: string;
  callbackTo: string;
};

export type SendOutcome =
  | { ok: true; callbackFrom: string | null; callbackTo: string | null }
  | { ok: false; fieldErrors?: Partial<Record<keyof RequestValues, string>>; error?: string }
  /** Numéro à confirmer par un code SMS avant le premier envoi (ADR 0501), au format +33…. */
  | { ok: false; verifyPhone: string };

/** Envoi aux artisans choisis (F-11) : règles et éligibilité vérifiées en base. */
/**
 * Nom demandé avec la première demande après l'inscription allégée (F-244) : enregistré sur le
 * profil avant l'envoi. Renvoie le message d'erreur du champ, ou null.
 */
export async function saveRequestLastName(lastName: string): Promise<string | null> {
  const parsed = requestLastNameSchema.safeParse(lastName);
  if (!parsed.success) return parsed.error.issues[0]?.message ?? fr.errors.generic;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return fr.errors.generic;
  const { error } = await supabase
    .from("profiles")
    .update({ last_name: parsed.data })
    .eq("user_id", data.user.id);
  return error ? fr.errors.generic : null;
}

export async function sendRequests(
  projectId: string,
  artisanIds: string[],
  values: RequestValues,
  lots: LotSelection = [],
): Promise<SendOutcome> {
  const parsed = requestFormSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<keyof RequestValues, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof RequestValues | undefined;
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, fieldErrors };
  }
  const r = parsed.data;
  const contact = {
    p_message: r.message,
    p_phone: r.phone,
    p_callback_mode: r.callbackMode,
    // Les types générés ne marquent pas ces paramètres comme pouvant être nuls.
    p_callback_from: r.callbackFrom as string,
    p_callback_to: r.callbackTo as string,
  };
  // Plusieurs métiers (ADR 0170) : un seul envoi, tout ou rien, comme sur le site.
  const { error } =
    lots.length === 0
      ? await supabase.rpc("send_project_requests", {
          p_project_id: projectId,
          p_artisan_ids: artisanIds,
          ...contact,
        })
      : await supabase.rpc("send_chantier_requests", {
          p_project_id: projectId,
          p_selections: [
            ...(artisanIds.length ? [{ project_id: projectId, artisan_ids: artisanIds }] : []),
            ...lots.map((lot) => ({ project_id: lot.projectId, artisan_ids: lot.artisanIds })),
          ],
          ...contact,
        });
  // Refus de la base (lot 117, ADR 0501) : demandes pas encore ouvertes (message de la base) ou
  // numéro à confirmer par un code SMS.
  if (error?.code === "22023" && error.hint === "telephone_a_verifier") {
    return { ok: false, verifyPhone: r.phone };
  }
  if (error) return { ok: false, error: sqlError(error) };
  return { ok: true, callbackFrom: r.callbackFrom, callbackTo: r.callbackTo };
}

/**
 * Code SMS envoyé au numéro (Edge Function `phone-verify`, ADR 0501) : portables français
 * seulement. « deja_verifie » : rien n'est envoyé, le numéro est déjà confirmé pour ce compte.
 * `phone` : le numéro au format international retenu par la fonction, à confirmer avec le code.
 */
export async function sendPhoneCode(
  phone: string,
): Promise<{ status: "envoye" | "deja_verifie"; phone: string } | { error: string }> {
  const { data, error } = await supabase.functions.invoke<{ status?: string; phone?: unknown }>(
    "phone-verify",
    { body: { phone } },
  );
  if (!error && (data?.status === "envoye" || data?.status === "deja_verifie")) {
    return {
      status: data.status,
      phone: typeof data.phone === "string" && data.phone ? data.phone : phone,
    };
  }
  // Refus expliqué par la fonction (numéro, délai, trop de codes, SMS indisponible) : son message.
  if (error instanceof FunctionsHttpError) {
    const body = (await error.context.json().catch(() => null)) as { error?: unknown } | null;
    if (typeof body?.error === "string" && body.error) return { error: body.error };
  }
  return { error: fr.errors.generic };
}

/** Code reçu par SMS saisi par le particulier : null s'il est bon, sinon le message à afficher. */
export async function confirmPhoneCode(phone: string, code: string): Promise<string | null> {
  const t = fr.request.phoneCheck;
  const parsed = phoneCodeSchema.safeParse(code);
  if (!parsed.success) return t.codeInvalid;
  const { data, error } = await supabase.rpc("verify_phone_code", {
    p_phone: phone,
    p_code: parsed.data,
  });
  if (error) return sqlError(error);
  if (data === "ok") return null;
  if (data === "faux") return t.wrong;
  return data === "expire" ? t.expired : fr.errors.generic;
}

/** Accepter en un toucher (ADR 0222) : créneaux proposés par les artisans, à choisir. */
export type SlotProposal = {
  id: string;
  artisan: string;
  slots: string[];
  /** Mot de l'artisan avec ses créneaux (F-483). */
  message: string | null;
  requestId: string;
  projectId: string;
};

export async function loadSlotProposals(): Promise<SlotProposal[]> {
  const { data } = await supabase.rpc("particulier_slot_proposals");
  return (data ?? [])
    .filter((p) => p.slots.length > 0)
    .map((p) => ({
      id: p.proposal_id,
      artisan: p.artisan_name,
      slots: p.slots,
      message: p.message ?? null,
      requestId: p.request_id,
      projectId: p.project_id,
    }));
}

/** Le client choisit l'un des créneaux : le rendez-vous est fixé, le chantier s'ouvre. */
export async function chooseSlot(
  proposalId: string,
  slot: string,
): Promise<{ chantierId: string } | { error: string }> {
  const { data, error } = await supabase.rpc("particulier_choose_slot", {
    p_proposal_id: proposalId,
    p_slot: slot,
  });
  if (error || !data) return { error: error ? sqlError(error) : fr.errors.generic };
  return { chantierId: data };
}
