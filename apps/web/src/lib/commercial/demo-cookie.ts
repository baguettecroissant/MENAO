/**
 * Cookie de la démo de l'espace commercial (ADR 0344) : la clé du lien de démo. Lu aussi par le
 * proxy et les réécritures du pré-lancement (présence seulement ; la page vérifie la clé).
 */
export const COMMERCIAL_DEMO_COOKIE = "menao_demo_commercial";
export const COMMERCIAL_DEMO_MAX_AGE = 60 * 60 * 24 * 7;
/**
 * Valeur du cookie pour l'équipe (ADR 0428) : ouverte depuis le back-office, sans clé de lien. Elle
 * ne vaut que pour un compte de l'équipe connecté (rôle revérifié par chaque page).
 */
export const COMMERCIAL_DEMO_STAFF = "equipe";
export const COMMERCIAL_DEMO_STAFF_PATH = "/commercial/demo/equipe";
