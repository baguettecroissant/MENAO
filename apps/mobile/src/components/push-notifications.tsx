import { pushActionTarget } from "@menao/core";
import * as Notifications from "expo-notifications";
import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { useEffect } from "react";
import { refuseRinging, showCall } from "@/lib/call-desk";
import { sitePage } from "@/lib/env";
import { appRouteForSitePath, sitePageForPath } from "@/lib/links";
import { dismissSheets } from "@/lib/dismiss-sheets";
import { emitLiveChange } from "@/lib/live-signal";
import { keepReply } from "@/lib/notification-reply";
import { paymentMomentHref } from "@/lib/payment-moment";
import {
  isCallNotification,
  isVisibleConversationLink,
  pushSupported,
  registerDevice,
  registerPushActions,
} from "@/lib/push";
import { useSession } from "@/lib/session";
import { useUnread } from "@/lib/unread";

// Au premier plan, la notification s'affiche aussi (bannière et son), sauf le message d'une
// conversation déjà à l'écran (ADR 0201) et l'appel de l'assistante, qui a son écran (F-510).
if (pushSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const call = isCallNotification(notification);
      if (call) emitLiveChange();
      const shown = !call && !isVisibleConversationLink(notification.request.content.data?.link);
      return {
        shouldShowBanner: shown,
        shouldShowList: shown,
        shouldPlaySound: shown,
        shouldSetBadge: false,
      };
    },
  });
}

/** La sonnerie dure moins d'une minute. */
const CALL_FRESH_MS = 120_000;
/** En millisecondes : l'iPhone compte en secondes. */
const notificationTime = ({ date }: Notifications.Notification) =>
  date < 1e11 ? date * 1000 : date;

/**
 * Écran concerné par la notification touchée : le bouton choisi (F-381), le moment « paiement
 * reçu » pour un paiement reçu par l'artisan, sinon le lien de l'e-mail, sinon le centre de
 * notifications.
 */
function openNotification(response: Notifications.NotificationResponse) {
  const data = response.notification.request.content.data;
  // Bouton touché dans la notification (F-381) : proposer ses créneaux, ou envoyer la réponse.
  const target = pushActionTarget(response.actionIdentifier, data?.link, response.userText);
  if (isCallNotification(response.notification)) {
    // Son appel (F-510). Une notification d'hier ne décroche ni ne refuse celui d'aujourd'hui.
    const fresh = Date.now() - notificationTime(response.notification) < CALL_FRESH_MS;
    if (target?.kind === "decline") {
      if (fresh) void refuseRinging();
      return;
    }
    dismissSheets();
    showCall(fresh && target?.kind === "answer");
    return;
  }
  dismissSheets();
  if (target?.kind === "accept") {
    router.push({
      pathname: "/opportunite/[id]",
      params: { id: target.requestId, accepter: "1" },
    });
    return;
  }
  if (target?.kind === "reply") {
    keepReply(target.chantierId, target.text);
    router.push(`/conversation/${target.chantierId}`);
    return;
  }
  // Paiement reçu par l'artisan : son moment en plein écran (lot 101, ADR 0443).
  const moment =
    typeof data?.notificationId === "string"
      ? paymentMomentHref(data.notificationId, data.type, data.moment as Record<string, unknown>)
      : null;
  if (moment) {
    router.push(moment);
    return;
  }
  const link = data?.link;
  // Demande préparée du jour de l'ouverture (lot 117) : la page du site, sans écran dans l'appli.
  const page = typeof link === "string" ? sitePageForPath(link) : null;
  if (page) {
    void WebBrowser.openBrowserAsync(sitePage(page));
    return;
  }
  const route = typeof link === "string" ? appRouteForSitePath(link) : null;
  router.push(route ?? "/notifications");
}

/**
 * Notifications push (F-41, ADR 0079) : appareil enregistré à chaque ouverture par un compte
 * connecté, compteurs de non-lus rafraîchis à la réception, écran concerné ouvert au toucher
 * (application fermée comprise).
 */
export function PushNotifications() {
  const { signedIn, session } = useSession();
  const { refresh } = useUnread();
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (signedIn && userId) void registerDevice();
  }, [signedIn, userId]);

  useEffect(() => {
    void registerPushActions();
  }, []);

  useEffect(() => {
    if (!pushSupported) return;
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      Notifications.clearLastNotificationResponse();
      openNotification(last);
    }
    const tapped = Notifications.addNotificationResponseReceivedListener(openNotification);
    const received = Notifications.addNotificationReceivedListener(() => refresh());
    return () => {
      tapped.remove();
      received.remove();
    };
  }, [refresh]);

  return null;
}
