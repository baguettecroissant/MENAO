import { MessagesScreen } from "@/components/messages/messages-screen";

/**
 * Onglet « Messages » de l'ouvrier (F-455, comme la barre du site) ; les autres places ouvrent leurs
 * messages depuis la bulle de la barre du haut (`/pro-messages`, ADR 0188).
 */
export default function ProMessagesTab() {
  return <MessagesScreen />;
}
