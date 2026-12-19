import { AccountScreen } from "@/components/account-screen";
import { fr } from "@/i18n/fr";

/**
 * « Mon compte » de l'artisan (ex « Identité et connexion », F-322), ouvert depuis « Mon profil »
 * (ADR 0129) : identité, connexion et sécurité, données, suppression du compte et déconnexion.
 */
export default function CompteReglages() {
  return <AccountScreen title={fr.proHub.rows.identity} />;
}
