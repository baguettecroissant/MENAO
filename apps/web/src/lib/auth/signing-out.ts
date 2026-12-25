/**
 * Déconnexion en cours dans cet onglet (F-326) : posé au clic sur « Me déconnecter », avant que
 * l'action du serveur n'efface la session. Les rafraîchissements automatiques (vue d'ensemble de
 * l'admin en direct) et les lectures d'avance des écrans s'arrêtent alors : partis après
 * l'effacement, ils trouveraient la page sans session et renverraient vers la connexion au lieu de
 * l'accueil.
 */
let signingOut = false;

export function markSigningOut() {
  signingOut = true;
}

/** Espace de nouveau ouvert dans cet onglet, sans rechargement : la déconnexion est finie. */
export function clearSigningOut() {
  signingOut = false;
}

export const isSigningOut = () => signingOut;
