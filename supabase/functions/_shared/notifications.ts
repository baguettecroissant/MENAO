// NotificationProvider (ADR 0002, 0017, 0078) : l'envoi passe par une interface, pour changer de
// fournisseur sans toucher au code métier. E-mails (Resend), SMS (Brevo, ADR 0239) et push (Expo).
import {
  CALL_CHANNEL,
  CALL_SOUND,
  CALL_TTL_SECONDS,
} from "../../../packages/core/src/push-actions.ts";
import { env } from "./env.ts";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Identifiant de la notification : jamais deux envois pour la même (24 h chez Resend). */
  idempotencyKey: string;
  /** Adresse de réponse (e-mail au comptable : la réponse va à l'artisan, F-63). */
  replyTo?: string;
};

/** `retry` : erreur passagère (réseau, quota, serveur), à retenter plus tard. */
export type SendResult = { ok: true } | { ok: false; error: string; retry: boolean };

export interface NotificationProvider {
  sendEmail(message: EmailMessage): Promise<SendResult>;
}

/** Expéditeur tant que le domaine d'envoi (notifications.menao.fr) n'est pas vérifié. */
const DEFAULT_FROM = "MENAO <notifications@menao.fr>";

/** Resend : https://resend.com/docs/api-reference/emails/send-email */
export class ResendProvider implements NotificationProvider {
  readonly #apiKey: string;
  readonly #from: string;

  constructor(apiKey: string, from: string) {
    this.#apiKey = apiKey;
    this.#from = from;
  }

  async sendEmail(message: EmailMessage): Promise<SendResult> {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.#apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": message.idempotencyKey,
        },
        body: JSON.stringify({
          from: this.#from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
          ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return { ok: true };
      // Code et nom d'erreur seulement : le message de Resend peut citer une adresse e-mail.
      const body = (await res.json().catch(() => null)) as { name?: unknown } | null;
      const name = typeof body?.name === "string" ? body.name : "erreur";
      return {
        ok: false,
        error: `resend ${res.status} ${name}`.slice(0, 200),
        retry: res.status === 429 || res.status >= 500,
      };
    } catch {
      return { ok: false, error: "resend injoignable", retry: true };
    }
  }
}

/** Fournisseur configuré, ou null si l'envoi n'est pas configuré (local, CI). */
export function notificationProvider(): NotificationProvider | null {
  const key = env("RESEND_API_KEY");
  return key ? new ResendProvider(key, env("EMAIL_FROM") || DEFAULT_FROM) : null;
}

// ---------------------------------------------------------------------------
// SMS (Brevo, ADR 0239) : rappels au client au nom de l'artisan, SMS de service.
// ---------------------------------------------------------------------------

export type SmsMessage = {
  /** Numéro au format international (+33…). */
  to: string;
  text: string;
  /** Identifiant de la notification (étiquette chez Brevo, jamais le numéro). */
  tag: string;
};

export interface SmsProvider {
  sendSms(message: SmsMessage): Promise<SendResult>;
}

/** Expéditeur alphanumérique (11 caractères au plus). */
const DEFAULT_SMS_SENDER = "MENAO";

/**
 * Brevo, SMS transactionnels : https://developers.brevo.com/docs/transactional-sms-endpoints.
 * TODO(legal) : accord de traitement (DPA) avec Brevo pour les numéros des clients des artisans.
 */
export class BrevoSmsProvider implements SmsProvider {
  readonly #apiKey: string;
  readonly #sender: string;

  constructor(apiKey: string, sender: string) {
    this.#apiKey = apiKey;
    this.#sender = sender;
  }

  async sendSms(message: SmsMessage): Promise<SendResult> {
    try {
      const res = await fetch("https://api.brevo.com/v3/transactionalSMS/send", {
        method: "POST",
        headers: {
          "api-key": this.#apiKey,
          accept: "application/json",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          sender: this.#sender,
          recipient: message.to.replace(/^\+/, ""),
          content: message.text,
          type: "transactional",
          tag: message.tag,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return { ok: true };
      // Code seulement : la réponse de Brevo peut citer le numéro.
      return {
        ok: false,
        error: `brevo ${res.status}`,
        retry: res.status === 429 || res.status >= 500,
      };
    } catch {
      return { ok: false, error: "brevo injoignable", retry: true };
    }
  }
}

/** Fournisseur de SMS configuré, ou null (pas de compte Brevo branché : aucun SMS ne part). */
export function smsProvider(): SmsProvider | null {
  const key = env("BREVO_API_KEY");
  return key ? new BrevoSmsProvider(key, env("SMS_SENDER") || DEFAULT_SMS_SENDER) : null;
}

/** Notification push vers un appareil (jeton Expo) : titre, texte et page concernée. */
export type PushMessage = {
  to: string;
  title: string;
  body: string;
  /** Chemin de la page concernée sur le site : l'application ouvre l'écran correspondant. */
  link: string;
  /**
   * Données de plus pour l'application (moment « paiement reçu », lot 101, ADR 0443) :
   * identifiant et type de la notification, champs utiles à l'écran.
   */
  extra?: Record<string, unknown>;
  /** Boutons de la notification (F-381) ; ignorés par une application plus ancienne. */
  category?: string;
  /**
   * L'assistante appelle (F-510) : son téléphone sonne, puis la notification n'a plus de sens. Une
   * application plus ancienne sonne comme d'habitude : canal et son inconnus, elle prend les siens.
   */
  ring?: boolean;
};

/**
 * Résultat par message, dans l'ordre des messages. `unregistered` : jeton refusé (application
 * désinstallée, notifications désactivées) ; `retry` : erreur passagère, à retenter plus tard.
 */
export type PushResult = { ok: true } | { ok: false; unregistered: boolean; retry: boolean };

export interface PushProvider {
  send(messages: readonly PushMessage[]): Promise<PushResult[]>;
}

/** 100 messages au plus par requête au service Expo. */
const EXPO_BATCH = 100;

/**
 * Service push d'Expo (spec §4 : Expo Notifications), qui relaie vers Apple et Google :
 * https://docs.expo.dev/push-notifications/sending-notifications/. Jeton d'accès facultatif.
 * TODO(legal) : vérifier l'accord de traitement (DPA) d'Expo et le transfert hors UE du titre et
 * de l'aperçu des notifications avant la mise en production, comme pour Resend et Brevo (F-41).
 */
export class ExpoPushProvider implements PushProvider {
  readonly #accessToken: string;

  constructor(accessToken: string) {
    this.#accessToken = accessToken;
  }

  async send(messages: readonly PushMessage[]): Promise<PushResult[]> {
    const results: PushResult[] = [];
    for (let i = 0; i < messages.length; i += EXPO_BATCH) {
      const chunk = messages.slice(i, i + EXPO_BATCH);
      results.push(...(await this.#sendChunk(chunk)));
    }
    return results;
  }

  async #sendChunk(chunk: readonly PushMessage[]): Promise<PushResult[]> {
    const retryAll = (): PushResult[] =>
      chunk.map(() => ({ ok: false, unregistered: false, retry: true }));
    try {
      const res = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...(this.#accessToken ? { Authorization: `Bearer ${this.#accessToken}` } : {}),
        },
        body: JSON.stringify(
          chunk.map((m) => ({
            to: m.to,
            title: m.title,
            body: m.body,
            data: { ...m.extra, link: m.link },
            ...(m.category ? { categoryId: m.category } : {}),
            sound: m.ring ? CALL_SOUND : "default",
            priority: "high",
            ...(m.ring && {
              channelId: CALL_CHANNEL,
              ttl: CALL_TTL_SECONDS,
              // Passe le mode « Conduite » de l'iPhone, si l'artisan l'a permis à MENAO.
              interruptionLevel: "time-sensitive",
            }),
          })),
        ),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        return res.status === 429 || res.status >= 500
          ? retryAll()
          : chunk.map(() => ({ ok: false, unregistered: false, retry: false }));
      }
      const body = (await res.json().catch(() => null)) as {
        data?: { status?: string; details?: { error?: string } }[];
      } | null;
      const tickets = Array.isArray(body?.data) ? body.data : [];
      return chunk.map((_, j): PushResult => {
        const ticket = tickets[j];
        if (ticket?.status === "ok") return { ok: true };
        return {
          ok: false,
          unregistered: ticket?.details?.error === "DeviceNotRegistered",
          retry: ticket === undefined,
        };
      });
    } catch {
      return retryAll();
    }
  }
}

/** Service push (Expo), toujours disponible : le jeton d'accès est facultatif. */
export function pushProvider(): PushProvider {
  return new ExpoPushProvider(env("EXPO_ACCESS_TOKEN"));
}
