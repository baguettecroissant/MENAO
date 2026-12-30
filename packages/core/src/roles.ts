/**
 * Rôles applicatifs (spec §3). Le rôle d'un utilisateur connecté est stocké dans
 * `auth.users.app_metadata.role`, modifiable uniquement côté serveur.
 * `visiteur` désigne l'absence de session : il n'est jamais stocké.
 */
export const ROLES = [
  "particulier",
  "artisan",
  "artisan_en_attente",
  "admin",
  "support",
  // Commercial de terrain (F-65, ADR 0205) : compte créé par un admin, jamais à l'inscription.
  "commercial",
  // Vérification des dossiers d'artisans et conformité (ADR 0286) : posé par un admin.
  "verification",
  // Équipe MENAO par métier (ADR 0640) : posés par la direction.
  "responsable_commercial",
  "marketing",
  "comptabilite",
  "visiteur",
] as const;

export type Role = (typeof ROLES)[number];
export type StoredRole = Exclude<Role, "visiteur">;

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/**
 * Accès au back-office (ADR 0640) : direction (`admin`), relation clients (`support`), responsable
 * commercial, marketing et comptabilité. `verification` (ADR 0286) n'est plus proposé.
 */
export const MENAO_ROLES = [
  "admin",
  "support",
  "responsable_commercial",
  "marketing",
  "comptabilite",
  "verification",
] as const satisfies readonly Role[];
export type MenaoRole = (typeof MENAO_ROLES)[number];

export function isTeam(role: Role): role is MenaoRole {
  return (MENAO_ROLES as readonly Role[]).includes(role);
}

export function isAdmin(role: Role): boolean {
  return role === "admin";
}

/** Lit le rôle depuis `app_metadata` (jamais depuis `user_metadata`). */
export function roleFromAppMetadata(appMetadata: unknown): Role {
  if (typeof appMetadata !== "object" || appMetadata === null) return "visiteur";
  const role = (appMetadata as { role?: unknown }).role;
  return isRole(role) ? role : "visiteur";
}

/**
 * Compte de démonstration de l'espace commercial (F-373, ADR 0544) : un vrai compte de connexion,
 * marqué par le serveur. Il n'a pas de fiche de commercial : la base ne lui montre rien, et le site
 * lui montre la conseillère fictive et ses données d'exemple.
 */
export function isCommercialDemoAccount(appMetadata: unknown): boolean {
  return (
    roleFromAppMetadata(appMetadata) === "commercial" &&
    (appMetadata as { commercial_demo?: unknown }).commercial_demo === true
  );
}

/** Page d'accueil après connexion selon le rôle. */
export function homePathForRole(role: Role): string {
  switch (role) {
    case "artisan":
      return "/pro/tableau-de-bord";
    case "artisan_en_attente":
      return "/pro/onboarding";
    case "admin":
    case "support":
    case "responsable_commercial":
    case "marketing":
    case "comptabilite":
    case "verification":
      // Un seul accueil, rempli selon les droits de chacun (ADR 0640).
      return "/admin";
    case "commercial":
      // « Bien démarrer » renvoie vers « Aujourd'hui » une fois le badge obtenu (ADR 0394).
      return "/commercial/demarrer?arrivee=1";
    case "visiteur":
      return "/connexion";
    default:
      return "/mon-espace";
  }
}

/**
 * Espace de l'application native selon le rôle (phase 6). Les visiteurs et les particuliers
 * partagent l'espace client : on visite et on cherche sans compte (ADR 0055). L'équipe MENAO
 * utilise le back-office web, les commerciaux leur espace sur le site (ADR 0205).
 */
export type AppSpace = "client" | "artisan" | "equipe";

/**
 * Le rôle lu dans le jeton de session date d'avant la validation (ADR 0371) : la base a déjà
 * passé l'artisan à « artisan », mais le jeton garde « artisan_en_attente » jusqu'à son
 * renouvellement (une heure au plus). Il faut alors renouveler la session plutôt que renvoyer
 * l'artisan vers son inscription.
 */
export function sessionRoleOutdated(role: Role, artisanStatus: string | null): boolean {
  return (
    role === "artisan_en_attente" &&
    (artisanStatus === "valide" || artisanStatus === "suspendu" || artisanStatus === "radie")
  );
}

export function appSpaceForRole(role: Role): AppSpace {
  if (isTeam(role) || role === "commercial") return "equipe";
  if (role === "artisan" || role === "artisan_en_attente") return "artisan";
  return "client";
}
