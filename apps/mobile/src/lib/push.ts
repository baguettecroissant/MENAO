import Constants from "expo-constants";
import { CALL_CHANNEL, CALL_LINK, CALL_SOUND, PUSH_ACTIONS, PUSH_CATEGORIES } from "@menao/core";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { fr } from "@/i18n/fr";
import { supabase } from "./supabase";

/** Notifications push sur iPhone et Android seulement (pas sur la version web de l'application). */
export const pushSupported = Platform.OS === "ios" || Platform.OS === "android";

export type PushPermission = "granted" | "denied" | "undetermined" | "unsupported";

/** Jeton de l'appareil enregistré pour le compte connecté, désinscrit à la déconnexion. */
let registeredToken: string | null = null;

/** Conversation affichée à l'écran : ses nouveaux messages n'y sonnent pas (ADR 0201). */
let visibleConversation: string | null = null;

export function setVisibleConversation(id: string | null): void {
  visibleConversation = id;
}

/** Push d'un message de la conversation affichée (lien « …/messages/<chantier> »). */
export function isVisibleConversationLink(link: unknown): boolean {
  return (
    typeof link === "string" &&
    visibleConversation !== null &&
    link.endsWith(`/messages/${visibleConversation}`)
  );
}

/** Autorisation du téléphone pour les notifications. */
export async function pushPermission(): Promise<PushPermission> {
  if (!pushSupported) return "unsupported";
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === "granted" || status === "denied" ? status : "undetermined";
  } catch {
    return "unsupported";
  }
}

/** Canal Android des notifications MENAO (requis avant la demande d'autorisation, Android 13+). */
async function ensureAndroidChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "MENAO",
    importance: Notifications.AndroidImportance.HIGH,
  });
  // L'assistante qui appelle (F-510) : sa sonnerie, réglable à part dans le téléphone.
  await Notifications.setNotificationChannelAsync(CALL_CHANNEL, {
    name: fr.push.calls,
    importance: Notifications.AndroidImportance.MAX,
    sound: CALL_SOUND,
    vibrationPattern: [0, 400, 200, 400],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    audioAttributes: {
      usage: Notifications.AndroidAudioUsage.NOTIFICATION_RINGTONE,
      contentType: Notifications.AndroidAudioContentType.SONIFICATION,
    },
  });
}

/** Son appel, parmi les notifications. */
export const isCallNotification = (notification: Notifications.Notification): boolean =>
  notification.request.content.data?.link === CALL_LINK;

/** Répondu, refusé ou passé : sa notification ne reste pas dans le téléphone. */
export async function clearCallNotifications(): Promise<void> {
  if (!pushSupported) return;
  try {
    for (const shown of await Notifications.getPresentedNotificationsAsync()) {
      if (isCallNotification(shown)) {
        await Notifications.dismissNotificationAsync(shown.request.identifier);
      }
    }
  } catch {
    // Elle s'efface d'un geste.
  }
}

/**
 * Boutons des notifications (F-381, ADR 0551), déclarés au téléphone à chaque ouverture. Ils ouvrent
 * l'application : un téléphone verrouillé demande d'abord Face ID ou le code.
 */
export async function registerPushActions(): Promise<void> {
  if (!pushSupported) return;
  const t = fr.push.actions;
  const options = { opensAppToForeground: true };
  try {
    // L'un après l'autre : déclarés ensemble, le second effaçait le premier (iPhone).
    await Notifications.setNotificationCategoryAsync(PUSH_CATEGORIES.request, [
      { identifier: PUSH_ACTIONS.accept, buttonTitle: t.accept, options },
      { identifier: PUSH_ACTIONS.view, buttonTitle: t.view, options },
    ]);
    await Notifications.setNotificationCategoryAsync(PUSH_CATEGORIES.message, [
      {
        identifier: PUSH_ACTIONS.reply,
        buttonTitle: t.reply,
        textInput: { submitButtonTitle: t.send, placeholder: t.placeholder },
        options,
      },
    ]);
    await Notifications.setNotificationCategoryAsync(PUSH_CATEGORIES.call, [
      { identifier: PUSH_ACTIONS.answer, buttonTitle: fr.proAgent.call.answer, options },
      {
        identifier: PUSH_ACTIONS.decline,
        buttonTitle: fr.proAgent.call.decline,
        // Application fermée, rien ne part : elle cesse de sonner et écrit le point.
        options: { opensAppToForeground: false, isDestructive: true },
      },
    ]);
  } catch {
    // Sans boutons, la notification s'ouvre au toucher comme avant.
  }
}

/**
 * Appareil enregistré pour le compte connecté (ADR 0079), à chaque ouverture de l'application,
 * si l'autorisation est déjà donnée : jeton Expo transmis à `register_push_token`. Sans effet sur
 * un simulateur, dans Expo Go sur Android ou si le service ne répond pas.
 */
export async function registerDevice(): Promise<void> {
  if (!pushSupported) return;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") return;
    const token = await expoPushToken();
    if (!token) return;
    const { error } = await supabase.rpc("register_push_token", {
      p_token: token,
      p_platform: Platform.OS === "ios" ? "ios" : "android",
    });
    if (!error) registeredToken = token;
  } catch {
    // Pas de notification push sur cet appareil : l'application fonctionne sans.
  }
}

/**
 * « Activer les notifications » : autorisation demandée au téléphone (une seule fois), puis
 * appareil enregistré.
 */
export async function enablePush(): Promise<PushPermission> {
  if (!pushSupported) return "unsupported";
  try {
    await ensureAndroidChannel();
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") return status === "denied" ? "denied" : "undetermined";
    await registerDevice();
    return "granted";
  } catch {
    return "unsupported";
  }
}

/** Jeton Expo de l'appareil (autorisation déjà donnée), ou null (simulateur, Expo Go Android…). */
async function expoPushToken(): Promise<string | null> {
  await ensureAndroidChannel();
  const projectId =
    (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ??
    Constants.easConfig?.projectId;
  if (!projectId) return null;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  return data;
}

/**
 * Notification d'ouverture pour un visiteur sans compte (F-244) : autorisation demandée au
 * téléphone, puis jeton de l'appareil, gardé seulement pour cette alerte.
 */
export async function launchPushToken(): Promise<
  { token: string; platform: "ios" | "android" } | PushPermission
> {
  if (!pushSupported) return "unsupported";
  try {
    await ensureAndroidChannel();
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") return status === "denied" ? "denied" : "undetermined";
    const token = await expoPushToken();
    if (!token) return "unsupported";
    return { token, platform: Platform.OS === "ios" ? "ios" : "android" };
  } catch {
    return "unsupported";
  }
}

/** Avant la déconnexion : l'appareil ne reçoit plus les notifications de ce compte. */
export async function unregisterDevice(): Promise<void> {
  const token = registeredToken;
  if (!token) return;
  registeredToken = null;
  await supabase.rpc("unregister_push_token", { p_token: token });
}
