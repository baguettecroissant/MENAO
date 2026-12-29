import {
  Building2,
  CalendarClock,
  Cpu,
  CalendarDays,
  FileText,
  Handshake,
  HardHat,
  Headset,
  House,
  Inbox,
  LayoutDashboard,
  ListTree,
  Map as MapIcon,
  MessageCircle,
  Phone,
  Radar,
  Repeat,
  Rocket,
  ScrollText,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Target,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { teamCan, type TeamPermission, type TeamPosition } from "@menao/core";
import type { ObjectName } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";

// « exemples » : aperçu de l'espace pro rempli d'exemples (ADR 0184). « commercial » : commerciaux
// de terrain (ADR 0205).
export type Space = "client" | "pro" | "admin" | "exemples" | "commercial";
export type BadgeKey =
  | "actions"
  | "messages"
  | "requests"
  | "quotes"
  | "reviews"
  | "appels"
  | "dossiers"
  | "conformite"
  | "tickets"
  | "candidates"
  | "secretary"
  | "company";
export type Badges = Partial<Record<BadgeKey, number>>;

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Espace artisan : l'objet photographié à la place de l'icône (« Établi », ADR 0614). */
  object?: ObjectName;
  /** Compteur d'éléments à traiter affiché à côté du libellé. */
  badge?: BadgeKey;
  /** Rubrique active seulement sur son adresse exacte (et sur `also`). */
  exact?: boolean;
  /** Autres débuts d'adresse rattachés à la rubrique (fiches d'un chantier, d'un devis…). */
  also?: readonly string[];
  /**
   * Back-office : accès, en plus des admins, qui voient la rubrique (ADR 0049, 0286). Le support
   * consulte les fiches en lecture seule ; la vérification traite les dossiers et la conformité.
   */
  roles?: readonly ("support" | "verification")[];
  /** Espace pro : rubrique réservée aux places qui ont ce droit (ADR 0241). */
  team?: TeamPermission;
  /** Barre du bas de l'espace artisan (F-456) : les quatre premières rubriques permises, dans cet ordre. */
  bar?: number;
  /** Exemples de l'espace pro (ADR 0184) : adresse à la place de `href` (page absente des exemples). */
  examplesHref?: string;
};
export type NavSection = {
  label?: string;
  items: readonly NavItem[];
};

/** Menu replié ou déplié, mémorisé dans un cookie pour un premier affichage sans saut. */
export const MENU_COOKIE = "menao_menu";

export const SPACE_HOME: Record<Space, string> = {
  client: "/mon-espace",
  pro: "/pro/tableau-de-bord",
  admin: "/admin",
  exemples: "/pro/decouvrir/tableau-de-bord",
  commercial: "/commercial/journee",
};

/**
 * Barre d'onglets en bas de l'écran, sur téléphone, dans l'espace des conseillers seulement
 * (ADR 0394, exception à l'ADR 0043) : l'outil de terrain s'utilise au pouce. Cinq rubriques (ADR 0427).
 */
export const COMMERCIAL_TABS = [
  {
    href: "/commercial/journee",
    label: fr.commercialField.tabs.home,
    icon: House,
    object: "cafe",
    // « Ma semaine » s'ouvre depuis la carte de l'accueil (lot 106, ADR 0453).
    also: ["/commercial/semaine"],
  },
  {
    href: "/commercial/prospects",
    label: fr.commercialField.tabs.field,
    icon: MapIcon,
    object: "carte_routiere",
    also: [
      "/commercial/tournee",
      "/commercial/montrer",
      "/commercial/contacts-chauds",
      "/commercial/recherche",
    ],
  },
  {
    href: "/commercial/resultats",
    label: fr.commercialField.tabs.gains,
    icon: TrendingUp,
    object: "recu",
    also: ["/commercial/documents"],
  },
  {
    href: "/commercial/outils",
    label: fr.commercialField.tabs.tools,
    icon: Wrench,
    object: "carnet",
    also: [
      // « Ma facturation » est rangée dans Outils (ADR 0451).
      "/commercial/facturation",
      "/commercial/aide",
      "/commercial/guide",
      "/commercial/objection",
      "/commercial/planning",
      "/commercial/annonces",
      "/commercial/defi",
      "/commercial/demarrer",
      "/commercial/notifications",
    ],
  },
] as const satisfies readonly NavItem[];

/**
 * « Inscrire un artisan » (ADR 0427) : le geste qui rapporte, bouton central de la barre du
 * téléphone et bouton en tête du menu sur ordinateur.
 */
export const COMMERCIAL_SIGNUP: NavItem = {
  href: "/commercial/inscriptions",
  label: fr.commercialField.tabs.signup,
  icon: UserPlus,
  also: ["/commercial/inscrire", "/commercial/artisans"],
};

/** Messages, accessibles depuis la barre du haut sur mobile (ADR 0043). */
export const SPACE_MESSAGES: Partial<Record<Space, string>> = {
  client: "/mon-espace/messages",
  pro: "/pro/messages",
};

// Menu regroupé (ADR 0188) : huit rubriques depuis la Secrétaire (ADR 0244). « Argent » réunit devis,
// factures et dépenses ; « Ma vitrine », fiche, avis, niveau et partage (onglets en haut de ces
// pages). « Mon entreprise » ferme la liste (ADR 0447), un objet réel par rubrique (ADR 0614).
const PRO_NAV: readonly NavSection[] = [
  {
    items: [
      {
        href: "/pro/tableau-de-bord",
        label: fr.pro.space.home,
        icon: House,
        object: "cafe",
        bar: 1,
      },
      {
        href: "/pro/demandes",
        label: fr.pro.space.requests,
        icon: Inbox,
        object: "lettre",
        bar: 5,
        badge: "requests",
        team: "requests",
      },
      {
        href: "/pro/chantiers",
        label: fr.pro.space.chantiers,
        icon: HardHat,
        object: "casque",
        bar: 3,
      },
      {
        href: "/pro/agenda",
        label: fr.pro.space.agenda,
        icon: CalendarDays,
        object: "ephemeride",
        bar: 2,
      },
      {
        href: "/pro/messages",
        label: fr.pro.space.messages,
        icon: MessageCircle,
        object: "carte",
        bar: 6,
        badge: "messages",
      },
      // Secrétaire dédiée (ADR 0244) : rubrique propre, pastille des appels à traiter.
      {
        href: "/pro/secretaire",
        label: fr.pro.space.secretary,
        icon: Headset,
        object: "combine",
        badge: "secretary",
        team: "secretary",
      },
      {
        // Lot 102 (ADR 0444) : la rubrique s'ouvre sur sa « Vue d'ensemble ».
        href: "/pro/argent",
        examplesHref: "/pro/devis",
        label: fr.pro.space.money,
        icon: Wallet,
        object: "terminal",
        bar: 4,
        badge: "quotes",
        also: [
          "/pro/devis",
          "/pro/factures",
          "/pro/clients",
          "/pro/depenses",
          "/pro/comptable",
          "/pro/bibliotheque",
          "/pro/paiements",
        ],
        team: "money",
      },
      {
        href: "/pro/profil",
        label: fr.pro.space.storefront,
        icon: Store,
        object: "cocarde",
        badge: "reviews",
        also: ["/pro/avis", "/pro/grade", "/pro/partager", "/pro/cartes-de-visite"],
        team: "storefront",
      },
      // « Mon entreprise » : activité, dossier, paiements, formule et équipe (ADR 0447).
      {
        href: "/pro/entreprise",
        label: fr.pro.space.myCompany,
        icon: Building2,
        object: "chemise",
        badge: "company",
        also: ["/pro/equipe"],
        // Pour qui gère l'entreprise : la page n'aurait rien à montrer au chef ni à l'ouvrier.
        team: "dossier",
      },
    ],
  },
];

/**
 * Rubriques de chaque espace (ADR 0035), dans l'ordre d'usage. Les notifications passent par la
 * cloche de la barre du haut et par le menu du compte.
 */
export const NAV: Record<Space, readonly NavSection[]> = {
  // « Chez vous » (F-461, ADR 0622) : un objet réel par rubrique, la maison en tête du menu ; aide et
  // application dans le menu du compte.
  client: [
    {
      items: [
        {
          href: "/mon-espace",
          label: fr.clientSpace.nav.home,
          icon: House,
          object: "cles",
          bar: 1,
          badge: "actions",
          exact: true,
          also: [
            "/mon-espace/chantiers",
            "/mon-espace/devis",
            "/mon-espace/nouvelle-demande",
            "/recherche",
          ],
        },
        {
          href: "/mon-espace/messages",
          label: fr.clientSpace.nav.messages,
          icon: MessageCircle,
          object: "lettre",
          bar: 2,
          badge: "messages",
        },
        {
          href: "/mon-espace/documents",
          label: fr.clientSpace.nav.documents,
          icon: FileText,
          object: "chemise",
          bar: 3,
        },
        {
          href: "/mon-espace/artisans",
          label: fr.clientSpace.nav.artisans,
          icon: Users,
          object: "carte",
          also: ["/mon-espace/inviter-un-artisan"],
        },
        {
          href: "/mon-espace/logement",
          label: fr.clientSpace.nav.logement,
          icon: Building2,
          bar: 4,
        },
      ],
    },
  ],
  pro: PRO_NAV,
  // Exemples (ADR 0184) : les mêmes rubriques que l'espace pro, sous /pro/decouvrir.
  exemples: PRO_NAV.map((section) => ({
    ...section,
    items: section.items.map((item) => ({
      ...item,
      href: (item.examplesHref ?? item.href).replace(/^\/pro\//, "/pro/decouvrir/"),
      also: item.also?.map((href) => href.replace(/^\/pro\//, "/pro/decouvrir/")),
    })),
  })),
  // Back-office rangé en six sections (ADR 0283, après l'ADR 0133) : un nom par chose, le nom du
  // menu est le titre de la page ; les rubriques à plusieurs pages ont des onglets
  // (components/admin/admin-tabs.tsx). Rubriques des accès support et vérification : `roles`
  // (ADR 0286).
  admin: [
    {
      items: [
        {
          href: "/admin",
          label: fr.admin.nav.overview,
          icon: LayoutDashboard,
          exact: true,
          // Onglet « Toute l'activité » (ADR 0146).
          also: ["/admin/activite"],
        },
        {
          href: "/admin/tickets",
          label: fr.admin.nav.tickets,
          icon: Inbox,
          badge: "tickets",
          roles: ["support"],
        },
      ],
    },
    {
      label: fr.appShell.sections.artisans,
      items: [
        // Demandes d'aide et inscriptions bloquées (F-338, ADR 0521).
        {
          href: "/admin/appels",
          label: fr.admin.nav.calls,
          icon: Phone,
          badge: "appels",
          roles: ["support"],
        },
        // Onglets par statut, dont « Inscriptions en cours » (ADR 0219).
        {
          href: "/admin/artisans",
          label: fr.admin.nav.artisans,
          icon: ShieldCheck,
          badge: "dossiers",
          roles: ["support", "verification"],
        },
        // Renouvellements, échéances et contrôles aléatoires du mois (ADR 0121).
        {
          href: "/admin/conformite",
          label: fr.admin.nav.compliance,
          icon: CalendarClock,
          badge: "conformite",
          roles: ["verification"],
        },
        // Objectif de demandes par artisan (ADR 0282).
        { href: "/admin/objectifs", label: fr.admin.nav.leads, icon: Target },
        // Pilotes de la secrétaire : lignes et compteurs (F-278, ADR 0474).
        {
          href: "/admin/secretaire",
          label: fr.admin.nav.secretary,
          icon: Headset,
          roles: ["support"],
        },
      ],
    },
    {
      label: fr.appShell.sections.clients,
      items: [
        { href: "/admin/demandes", label: fr.admin.nav.requests, icon: Send, roles: ["support"] },
        {
          href: "/admin/chantiers",
          label: fr.admin.nav.chantiers,
          icon: HardHat,
          roles: ["support"],
        },
        { href: "/admin/personnes", label: fr.admin.nav.people, icon: Users, roles: ["support"] },
      ],
    },
    {
      label: fr.appShell.sections.growth,
      items: [
        // Tour de contrôle des demandes : cases, retards et campagnes (F-221, ADR 0420).
        { href: "/admin/tour-de-controle", label: fr.admin.nav.tower, icon: Radar },
        // Équipe de lancement et planning de chacun (F-66, ADR 0208).
        { href: "/admin/lancement", label: fr.admin.nav.launch, icon: Rocket },
        // Carte des artisans et de la demande, entonnoir des recherches (ADR 0181).
        { href: "/admin/marche", label: fr.admin.nav.market, icon: MapIcon },
        // Commerciaux (ADR 0205), Partenaires (ADR 0136) et Parrainages (ADR 0143), en onglets.
        {
          href: "/admin/commerciaux",
          label: fr.admin.nav.contributors,
          icon: Handshake,
          // Candidatures de commerciaux à traiter (ADR 0389).
          badge: "candidates",
          also: ["/admin/candidats", "/admin/partenaires", "/admin/parrainages"],
        },
      ],
    },
    {
      // Lecture seule (ADR 0051) : MENAO n'encaisse que l'abonnement des artisans.
      label: fr.appShell.sections.money,
      items: [
        { href: "/admin/paiements", label: fr.admin.nav.payments, icon: Wallet },
        { href: "/admin/abonnements", label: fr.admin.nav.subscriptions, icon: Repeat },
      ],
    },
    {
      // Listes de référence, journal d'audit et suivi technique (ADR 0052).
      label: fr.appShell.sections.system,
      items: [
        // Réglages de la plateforme et équipe MENAO, en onglets (ADR 0284).
        { href: "/admin/reglages", label: fr.admin.nav.settings, icon: SlidersHorizontal },
        { href: "/admin/referentiels", label: fr.admin.nav.references, icon: ListTree },
        { href: "/admin/journal", label: fr.admin.nav.journal, icon: ScrollText },
        // IA et notifications Stripe et DocuSeal, en onglets.
        { href: "/admin/technique", label: fr.admin.nav.technical, icon: Cpu },
      ],
    },
  ],
  // Commerciaux de terrain (ADR 0205) : « Bien démarrer » et la tournée (ADR 0394), leur code et
  // leurs inscrits, leur journée, leur planning
  // de lancement (ADR 0208) et leurs prospects (ADR 0206), leurs résultats et leurs primes
  // (ADR 0207), puis le guide terrain.
  // Cinq rubriques, les mêmes sur ordinateur et sur téléphone (ADR 0427) : Accueil, Terrain,
  // Gains, Outils, et « Inscrire un artisan » en bouton à part (`COMMERCIAL_SIGNUP`).
  commercial: [{ items: COMMERCIAL_TABS }],
};

/** L'application est publiée dès qu'un lien de magasin est configuré (même règle que l'accueil). */
const APP_PUBLISHED = Boolean(
  process.env.NEXT_PUBLIC_APP_STORE_URL || process.env.NEXT_PUBLIC_PLAY_STORE_URL,
);

/** Particulier, téléphone : pages où la cloche et le compte sont posés à côté du titre (F-461). */
const CLIENT_TOP_PAGES: readonly string[] = [
  "/mon-espace",
  "/mon-espace/messages",
  "/mon-espace/documents",
  "/mon-espace/artisans",
  "/mon-espace/aide",
  "/mon-espace/application",
  "/compte",
  "/notifications",
  "/echanges",
];

/**
 * Artisan, téléphone : pages de rubrique, où les messages, la cloche et le compte sont posés à côté
 * du titre (F-456). Les fiches et les formulaires ont leur retour.
 */
const PRO_TOP_PAGES: readonly string[] = [
  "tableau-de-bord",
  "demandes",
  "demandes/appels-offres",
  "chantiers",
  "agenda",
  "messages",
  "secretaire",
  "argent",
  "devis",
  "devis/reglages",
  "factures",
  "clients",
  "depenses",
  "bibliotheque",
  "comptable",
  "paiements",
  "suivi",
  "profil",
  "avis",
  "grade",
  "partager",
  "entreprise",
  "equipe",
  "aide",
];
/** Conseiller, téléphone : pages qui commencent par leur titre ; les autres, par un retour. */
const FIELD_TOP_PAGES: readonly string[] = [
  "journee",
  "prospects",
  "tournee",
  "resultats",
  "outils",
  "inscriptions",
  "inscrire",
  "artisans",
  "contacts-chauds",
  "demarrer",
  "guide",
  "planning",
  "annonces",
  "aide",
];
const ACCOUNT_TOP_PAGES: readonly string[] = ["/compte", "/notifications", "/echanges"];

export const isTopPage = (space: Space, pathname: string) =>
  space === "client"
    ? CLIENT_TOP_PAGES.includes(pathname)
    : ACCOUNT_TOP_PAGES.includes(pathname) ||
      (space === "commercial"
        ? FIELD_TOP_PAGES.includes(pathname.replace("/commercial/", ""))
        : PRO_TOP_PAGES.includes(pathname.replace(/^\/pro\/(decouvrir\/)?/, "")));

/** Liens du menu du compte (en plus de la déconnexion). */
export const ACCOUNT_LINKS: Record<
  Space,
  readonly { href: string; label: string; team?: TeamPermission }[]
> = {
  client: [
    { href: "/compte", label: fr.account.title },
    { href: "/mon-espace/artisans", label: fr.clientSpace.nav.artisans },
    { href: "/notifications", label: fr.clientApp.notifications },
    { href: "/echanges", label: fr.exchanges.title },
    { href: "/mon-espace/aide", label: fr.clientSpace.nav.help },
    // L'application, une fois publiée (F-461 : elle était en bas du menu).
    ...(APP_PUBLISHED ? [{ href: "/mon-espace/application", label: fr.clientSpace.nav.app }] : []),
  ],
  // Lot A (ADR 0446) : rien de ce que le menu de gauche montre déjà (profil, fiche, notifications,
  // aide). Grand rangement (F-332, ADR 0515) : les échanges avec l'équipe passent dans « Aide et
  // support » ; reste le compte (« Me déconnecter » suit à part).
  pro: [{ href: "/compte", label: fr.account.title }],
  admin: [],
  commercial: [
    { href: "/compte", label: fr.account.title },
    // Notifications sur le téléphone (ADR 0396).
    { href: "/commercial/notifications", label: fr.commercialField.moments.push.nav },
    { href: "/commercial/aide", label: fr.appShell.help },
  ],
  exemples: [
    { href: "/compte", label: fr.pro.hub.rows.identity },
    { href: "/contact", label: fr.appShell.help },
  ],
};

/** Liens du menu du compte ; dans l'espace pro, selon la place dans l'entreprise (ADR 0241). */
export function accountLinksFor(space: Space, teamPosition?: TeamPosition | null) {
  return ACCOUNT_LINKS[space].filter(
    (link) => !link.team || !teamPosition || teamCan(teamPosition, link.team),
  );
}

const startsWith = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export function isActive(item: NavItem, pathname: string): boolean {
  if (item.exact ? pathname === item.href : startsWith(pathname, item.href)) return true;
  return item.also?.some((href) => startsWith(pathname, href)) ?? false;
}

/**
 * Rubriques d'un espace pour un rôle : le support et la vérification ne voient que les leurs
 * (ADR 0049, 0286) ; dans l'espace pro, chaque place de l'équipe voit celles de ses droits
 * (ADR 0241).
 */
export function navFor(
  space: Space,
  role?: string | null,
  teamPosition?: TeamPosition | null,
): readonly NavSection[] {
  const keep =
    space === "admin" && (role === "support" || role === "verification")
      ? (item: NavItem) => item.roles?.includes(role) === true
      : space === "pro" && teamPosition
        ? (item: NavItem) => !item.team || teamCan(teamPosition, item.team)
        : null;
  if (!keep) return NAV[space];
  return NAV[space]
    .map((section) => ({ ...section, items: section.items.filter(keep) }))
    .filter((section) => section.items.length > 0);
}

/** Rubriques de la barre du bas, sur téléphone (F-456, ADR 0619). */
export function barItems(
  space: "pro" | "exemples" | "client",
  role?: string | null,
  teamPosition?: TeamPosition | null,
): readonly NavItem[] {
  return navFor(space, role, teamPosition)
    .flatMap((section) => section.items)
    .filter((item) => item.bar)
    .sort((a, b) => a.bar! - b.bar!)
    .slice(0, 4);
}

/** Rubrique de la page affichée, pour la barre du haut. */
export function activeItem(space: Space, pathname: string): NavItem | null {
  for (const section of NAV[space]) {
    for (const item of section.items) if (isActive(item, pathname)) return item;
  }
  return null;
}
