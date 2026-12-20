import { AccountScreen } from "@/components/account-screen";
import { fr } from "@/i18n/fr";

/**
 * « Mon compte » de l'artisan (ex « Identité et connexion », F-322), ouvert depuis « Moi » : identité,
 * connexion et sécurité, données et suppression du compte. La déconnexion et « Mes échanges avec
 * MENAO » sont dans « Moi » et « Aide et support » (lot 5, F-332).
 */
export default function CompteReglages() {
  return <AccountScreen title={fr.proHub.rows.identity} />;
}
