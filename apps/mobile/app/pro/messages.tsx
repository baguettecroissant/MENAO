import { MessagesScreen } from "@/components/messages/messages-screen";

/**
 * Onglet « Messages » de l'ouvrier (F-455, comme la barre du site) ; les autres places ouvrent leurs
 * messages depuis la bulle à droite du titre (`/pro-messages`).
 */
export default function ProMessagesTab() {
  return <MessagesScreen />;
}
