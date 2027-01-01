// Edge Function notify (F-41) : envoie les notifications en attente, par e-mail (Resend) et en
// push vers l'application (Expo) et vers les navigateurs abonnés (web push, ADR 0396). Appelée chaque minute par la base (pg_cron + pg_net), et dès
// l'envoi d'un message de la messagerie, avec un secret partagé ; aucune donnée personnelle
// journalisée (CLAUDE.md règle 11). ADR 0017, 0078, 0201.
// Jour de l'ouverture des demandes (lot 117, ADR 0501) : « C'est ouvert », un seul e-mail ou push
// par alerte « Me prévenir », puis l'alerte est effacée.
import { PUSH_CATEGORIES, pushCategoryFor } from "../../../packages/core/src/push-actions.ts";
import { messagePushContent, notificationContent } from "../../../packages/emails/src/content.ts";
import { launchAlertPush } from "../../../packages/emails/src/launch-alert.ts";
import { smsContent } from "../../../packages/emails/src/sms.ts";
import { secretaryReminderSms } from "../../../packages/core/src/secretary-rules.ts";
import {
  isDeliverableAddress,
  renderLaunchAlert,
  renderNotification,
  type NotificationType,
} from "../../../packages/emails/src/index.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import {
  notificationProvider,
  pushProvider,
  smsProvider,
  type PushMessage,
} from "../_shared/notifications.ts";
import { sendWebPush, webPushEnabled, type WebPushSubscription } from "../_shared/web-push.ts";

const BATCH_SIZE = 20;
const PUSH_BATCH_SIZE = 50;
const LAUNCH_ALERT_BATCH_SIZE = 50;

type Claimed = {
  id: string;
  type: NotificationType;
  data: Record<string, unknown> | null;
  email: string | null;
  first_name: string | null;
};

type ClaimedMessagePush = {
  id: string;
  chantier_id: string;
  titre: string | null;
  auteur: string | null;
  destinataire: string;
  kind: string;
  apercu: string | null;
  tokens: string[] | null;
};

type ClaimedPush = {
  id: string;
  type: NotificationType;
  data: Record<string, unknown> | null;
  tokens: string[] | null;
  /** Navigateurs abonnés (web push, ADR 0396). */
  web: WebPushSubscription[] | null;
};

type PushTarget = {
  id: string;
  tokens: string[] | null;
  web?: WebPushSubscription[] | null;
  message: Omit<PushMessage, "to">;
};

/**
 * Envoi d'un lot vers chaque appareil du destinataire : réussi dès qu'un appareil l'a reçu ; les
 * jetons refusés par le service sont oubliés. Le résultat est enregistré par `complete`.
 */
async function pushBatch(
  admin: ReturnType<typeof adminClient>,
  targets: PushTarget[],
  complete: string,
) {
  const messages = targets.flatMap((n) =>
    (n.tokens ?? []).map((to) => ({ id: n.id, message: { to, ...n.message } })),
  );
  const results = messages.length ? await pushProvider().send(messages.map((m) => m.message)) : [];
  const outcome = new Map<string, { sent: boolean; retry: boolean }>();
  const forgotten: string[] = [];
  messages.forEach((m, i) => {
    const result = results[i] ?? { ok: false, unregistered: false, retry: true };
    const current = outcome.get(m.id) ?? { sent: false, retry: false };
    if (result.ok) current.sent = true;
    else {
      if (result.unregistered) forgotten.push(m.message.to);
      if (result.retry) current.retry = true;
    }
    outcome.set(m.id, current);
  });
  if (forgotten.length) await admin.rpc("forget_push_tokens", { p_tokens: forgotten });
  // Navigateurs abonnés : réussi dès qu'un appareil l'a reçu, abonnements disparus oubliés.
  const goneEndpoints: string[] = [];
  if (webPushEnabled()) {
    for (const n of targets) {
      for (const sub of n.web ?? []) {
        const result = await sendWebPush(sub, {
          title: n.message.title,
          body: n.message.body,
          link: n.message.link ?? "/",
        });
        const current = outcome.get(n.id) ?? { sent: false, retry: false };
        if (result.ok) current.sent = true;
        else if (result.gone) goneEndpoints.push(sub.endpoint);
        else if (result.retry) current.retry = true;
        outcome.set(n.id, current);
      }
    }
  }
  if (goneEndpoints.length) await admin.rpc("forget_web_push", { p_endpoints: goneEndpoints });
  let pushed = 0;
  let pushFailed = 0;
  for (const n of targets) {
    const result = outcome.get(n.id) ?? { sent: false, retry: false };
    await admin.rpc(complete, {
      p_id: n.id,
      p_sent: result.sent,
      p_retry: !result.sent && result.retry,
    });
    if (result.sent) pushed++;
    else pushFailed++;
  }
  return { pushed, pushFailed };
}

/** Paiements reçus par l'artisan : l'application ouvre leur moment en plein écran (lot 101). */
const PAYMENT_MOMENTS = ["acompte_paye", "demarrage_paye", "solde_paye"];

function paymentMomentExtra(n: ClaimedPush): Record<string, unknown> | undefined {
  const data = (n.data ?? {}) as Record<string, unknown>;
  if (!PAYMENT_MOMENTS.includes(n.type) || data.destinataire !== "artisan") return undefined;
  const { destinataire, chantier_id, titre, client, montant } = data;
  return {
    notificationId: n.id,
    type: n.type,
    moment: { destinataire, chantier_id, titre, client, montant },
  };
}

/** Pushes en attente : mêmes textes que le centre de notifications (objet, aperçu et page de l'e-mail). */
async function sendPushes(admin: ReturnType<typeof adminClient>) {
  const { data, error } = await admin.rpc("claim_push_notifications", { p_limit: PUSH_BATCH_SIZE });
  if (error) return { pushed: 0, pushFailed: 0 };
  const targets = ((data ?? []) as ClaimedPush[]).map((n) => {
    const content = notificationContent(n.type, n.data ?? {}, { siteUrl: "", firstName: null });
    return {
      id: n.id,
      tokens: n.tokens,
      web: n.web,
      message: {
        title: content.subject,
        body: content.preview,
        link: content.cta.url || "/",
        extra: paymentMomentExtra(n),
        category: pushCategoryFor(n.type, n.data?.moment),
        ring: pushCategoryFor(n.type, n.data?.moment) === PUSH_CATEGORIES.call,
      },
    };
  });
  return pushBatch(admin, targets, "complete_push_notification");
}

/** Pushes des messages (ADR 0201) : un par message, l'auteur en titre et le début du texte. */
async function sendMessagePushes(admin: ReturnType<typeof adminClient>) {
  const { data, error } = await admin.rpc("claim_message_pushes", { p_limit: PUSH_BATCH_SIZE });
  if (error) return { pushed: 0, pushFailed: 0 };
  const targets = ((data ?? []) as ClaimedMessagePush[]).map((n) => ({
    id: n.id,
    tokens: n.tokens,
    message: {
      ...messagePushContent({
        chantierId: n.chantier_id,
        auteur: n.auteur,
        destinataire: n.destinataire,
        kind: n.kind,
        apercu: n.apercu,
      }),
      category: PUSH_CATEGORIES.message,
    },
  }));
  return pushBatch(admin, targets, "complete_message_push");
}

type ClaimedLaunchAlert = {
  id: string;
  email: string | null;
  push_token: string | null;
  path: string | null;
  first_name: string | null;
  trade_label: string | null;
  summary: string | null;
  ville_nom: string | null;
};

/** E-mail « C'est ouvert » parti, ou rien à envoyer (pas d'adresse, domaine réservé). */
async function launchEmailDone(
  provider: ReturnType<typeof notificationProvider>,
  a: ClaimedLaunchAlert,
  siteUrl: string,
): Promise<boolean> {
  // Domaines réservés (comptes de démonstration ou de test) : rien ne part, jamais.
  if (!a.email || !isDeliverableAddress(a.email)) return true;
  if (!provider) return false;
  const email = renderLaunchAlert(
    {
      firstName: a.first_name,
      path: a.path ?? "/",
      tradeLabel: a.trade_label,
      summary: a.summary,
      city: a.ville_nom,
    },
    siteUrl,
  );
  const result = await provider.sendEmail({
    to: a.email,
    ...email,
    idempotencyKey: `ouverture-${a.id}`,
  });
  return result.ok;
}

/**
 * « C'est ouvert » (lot 117, ADR 0501) : alertes « Me prévenir » réservées par la base (rien tant
 * que les demandes sont fermées), e-mail et push vers la page du projet gardé. Une alerte est
 * effacée quand chacun de ses canaux est parti (ou ne pourra jamais partir : domaine réservé,
 * appareil désinstallé) ; sinon la base la reprend une heure plus tard. Jamais de SMS.
 */
async function sendLaunchAlerts(admin: ReturnType<typeof adminClient>, siteUrl: string) {
  const { data, error } = await admin.rpc("claim_launch_alerts", {
    p_limit: LAUNCH_ALERT_BATCH_SIZE,
  });
  const alerts = error ? [] : ((data ?? []) as ClaimedLaunchAlert[]);
  if (!alerts.length) return { sent: 0, failed: 0 };
  const provider = notificationProvider();
  const withPush = alerts.filter((a) => a.push_token);
  const pushResults = withPush.length
    ? await pushProvider().send(
        withPush.map((a) => ({ to: a.push_token ?? "", ...launchAlertPush(a.path ?? "/") })),
      )
    : [];
  const pushed = new Map(
    withPush.map((a, i) => {
      const result = pushResults[i];
      return [a.id, result !== undefined && (result.ok || result.unregistered)];
    }),
  );
  const done: string[] = [];
  for (const a of alerts) {
    const emailDone = await launchEmailDone(provider, a, siteUrl);
    if (emailDone && (!a.push_token || pushed.get(a.id) === true)) done.push(a.id);
  }
  if (done.length) {
    const { error: doneError } = await admin.rpc("launch_alerts_sent", { p_ids: done });
    // Non effacées : reprises dans une heure, sans nouvel e-mail (clé d'idempotence de Resend).
    if (doneError) console.error("notify : alertes d'ouverture non effacées", doneError.code);
  }
  return { sent: done.length, failed: alerts.length - done.length };
}

/** Comparaison à temps constant du secret partagé. */
function sameSecret(received: string, expected: string): boolean {
  const a = new TextEncoder().encode(received);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/**
 * Rappels au client par SMS (ADR 0239) : numéro lu au moment de l'envoi dans la demande du
 * chantier. Sans compte Brevo branché, les SMS sont classés en échec (« sms non configuré »),
 * sans nouvel essai : rien ne part plus tard avec du retard.
 */
async function sendSmsBatch(admin: ReturnType<typeof adminClient>, siteUrl: string) {
  const { data, error } = await admin.rpc("claim_sms_notifications", { p_limit: BATCH_SIZE });
  if (error) return { sent: 0, failed: 0 };
  const provider = smsProvider();
  const site = siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "") || "menao.fr";
  let sent = 0;
  let failed = 0;
  for (const n of (data ?? []) as {
    id: string;
    type: string;
    data: Record<string, unknown> | null;
    phone: string | null;
  }[]) {
    const text = smsContent(n.type, n.data ?? {}, site);
    const result =
      !text || !n.phone
        ? { ok: false as const, error: "sms impossible", retry: false }
        : !provider
          ? { ok: false as const, error: "sms non configuré", retry: false }
          : await provider.sendSms({ to: n.phone, text, tag: n.id });
    await admin.rpc("complete_notification", {
      p_id: n.id,
      p_sent: result.ok,
      p_error: result.ok ? null : result.error,
      p_retry: !result.ok && result.retry,
    });
    if (result.ok) sent++;
    else failed++;
  }
  return { sent, failed };
}

/**
 * Rappel la veille des rendez-vous pris au téléphone par la secrétaire de l'artisan (F-425, ADR
 * 0593) : la personne n'a pas de compte, son numéro est celui de l'appel. Relu en base au moment de
 * l'envoi (annulé ou déplacé : rien ne part). Un échec n'est pas retenté.
 */
async function sendSecretaryReminders(admin: ReturnType<typeof adminClient>) {
  const { data, error } = await admin.rpc("claim_secretary_reminders", { p_limit: BATCH_SIZE });
  if (error) return { sent: 0, failed: 0 };
  const provider = smsProvider();
  let sent = 0;
  let failed = 0;
  for (const r of (data ?? []) as {
    id: string;
    phone: string;
    entreprise: string | null;
    rendez_vous: string;
    lieu: string | null;
    ligne: string | null;
  }[]) {
    const result = provider
      ? await provider.sendSms({
          to: r.phone,
          text: secretaryReminderSms({
            company: r.entreprise ?? "",
            at: new Date(r.rendez_vous),
            place: r.lieu,
            phone: r.ligne,
          }),
          tag: r.id,
        })
      : { ok: false };
    await admin.rpc("complete_secretary_reminder", { p_id: r.id, p_sent: result.ok });
    if (result.ok) sent++;
    else failed++;
  }
  return { sent, failed };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = env("NOTIFY_SECRET");
  if (!secret || !sameSecret(req.headers.get("x-menao-secret") ?? "", secret)) {
    return json({ error: "non autorisé" }, 401);
  }
  const admin = adminClient();
  // Messages d'abord : la fonction est appelée dès l'envoi d'un message (ADR 0201).
  const messagePushes = await sendMessagePushes(admin);
  // E-mails : seulement si l'envoi est configuré (Resend) ; le push n'en dépend pas.
  const provider = notificationProvider();
  const { data, error } = provider
    ? await admin.rpc("claim_notifications", { p_limit: BATCH_SIZE })
    : { data: [], error: null };
  if (error) return json({ error: "indisponible" }, 503);

  // Liens des e-mails : première origine autorisée du site (staging, puis production).
  const siteUrl = (env("SITE_URLS").split(",")[0] ?? "").trim();
  let sent = 0;
  let failed = 0;
  for (const n of (provider ? (data ?? []) : []) as Claimed[]) {
    const email = renderNotification(n.type, n.data ?? {}, { siteUrl, firstName: n.first_name });
    // Domaines réservés (comptes de démonstration ou de test) : aucun envoi, aucun rebond.
    const result =
      !n.email || !provider
        ? { ok: false as const, error: "adresse absente", retry: false }
        : !isDeliverableAddress(n.email)
          ? { ok: false as const, error: "domaine réservé", retry: false }
          : await provider.sendEmail({ to: n.email, ...email, idempotencyKey: n.id });
    await admin.rpc("complete_notification", {
      p_id: n.id,
      p_sent: result.ok,
      p_error: result.ok ? null : result.error,
      p_retry: !result.ok && result.retry,
    });
    if (result.ok) sent++;
    else failed++;
  }
  const sms = await sendSmsBatch(admin, siteUrl);
  const reminders = await sendSecretaryReminders(admin);
  const notificationPushes = await sendPushes(admin);
  const pushed = notificationPushes.pushed + messagePushes.pushed;
  const pushFailed = notificationPushes.pushFailed + messagePushes.pushFailed;
  const launch = await sendLaunchAlerts(admin, siteUrl);
  const counts = {
    sent,
    failed,
    sms: sms.sent,
    smsFailed: sms.failed,
    rappels: reminders.sent,
    rappelsFailed: reminders.failed,
    pushed,
    pushFailed,
    ouverture: launch.sent,
    ouvertureFailed: launch.failed,
  };
  // Comptes seulement : ni adresse, ni numéro, ni contenu, ni jeton.
  console.log(JSON.stringify(counts));
  return json(counts);
});
