import {
  BookHeart,
  Building2,
  CalendarDays,
  FileText,
  HardHat,
  Headset,
  House,
  Inbox,
  type LucideIcon,
  Map as MapIcon,
  MessageCircle,
  StickyNote,
  Store,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { teamCan, type TeamPermission } from "@menao/core";
import type { ObjectName } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import type { ShellAccount } from "@/lib/client/shell";

// « exemples » : aperçu de l'espace pro rempli d'exemples (ADR 0184). « commercial » : commerciaux
// de terrain (ADR 0205).
export type Space = "client" | "pro" | "admin" | "exemples" | "commercial";
export type BadgeKey =
  "actions" | "messages" | "requests" | "quotes" | "reviews" | "tasks" | "secretary" | "company";
export type Badges = Partial<Record<BadgeKey, number>>;

export type NavItem = {
  href: string;
  label: string;
  icon?: LucideIcon;
  /** Espace artisan et administration : l'objet photographié à la place de l'icône (« Établi », ADR 0614). */
  object?: ObjectName;
  /** Compteur d'éléments à traiter affiché à côté du libellé. */
  badge?: BadgeKey;
  /** Rubrique active seulement sur son adresse exacte (et sur `also`). */
  exact?: boolean;
  /** Autres débuts d'adresse rattachés à la rubrique (fiches d'un chantier, d'un devis…). */
  also?: readonly string[];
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

export type FieldTab = NavItem & {
  icon: LucideIcon;
  /** Menu de l'ordinateur seulement : au téléphone, on y va depuis une autre rubrique. */
  wide?: boolean;
};

/**
 * Rubriques de l'espace des conseillers (F-514, ADR 0673), salariés comme indépendants. Au
 * téléphone, les cinq premières sont dans la barre du bas (ADR 0394, exception à l'ADR 0043) ;
 * « Mes artisans » et le livre d'or n'ont leur ligne que sur ordinateur.
 */
export const COMMERCIAL_TABS: readonly FieldTab[] = [
  {
    href: "/commercial/journee",
    label: fr.advisor.tabs.home,
    icon: House,
    object: "cocarde",
    also: ["/commercial/moi", "/commercial/gains", "/commercial/facturation"],
  },
  {
    href: "/commercial/planning",
    label: fr.advisor.tabs.planning,
    icon: CalendarDays,
    object: "ephemeride",
    also: ["/commercial/en-tournee"],
  },
  {
    href: "/commercial/prospects",
    label: fr.advisor.tabs.field,
    icon: MapIcon,
    object: "carte_routiere",
    also: ["/commercial/tournee", "/commercial/contacts-chauds", "/commercial/recherche"],
  },
  {
    href: "/commercial/artisans",
    label: fr.advisor.tabs.artisans,
    icon: Users,
    object: "chemise",
    wide: true,
  },
  {
    href: "/commercial/resultats",
    label: fr.advisor.tabs.results,
    icon: TrendingUp,
    object: "coupe",
    also: ["/commercial/ambassadeurs", "/commercial/defi"],
  },
  {
    href: "/commercial/outils",
    label: fr.advisor.tabs.tools,
    icon: Wrench,
    object: "casque",
    also: [
      "/commercial/presentation",
      "/commercial/montrer",
      "/commercial/aide",
      "/commercial/guide",
      "/commercial/objection",
      "/commercial/lancement",
      "/commercial/annonces",
      "/commercial/demarrer",
      "/commercial/notifications",
      "/commercial/documents",
    ],
  },
  {
    href: "/commercial/livre-dor",
    label: fr.advisor.tabs.guestbook,
    icon: BookHeart,
    object: "plume",
    wide: true,
  },
];

const LEAD = "/commercial/equipe";

/** Rubriques du responsable d'équipe : les mêmes mots, vus pour toute l'équipe. */
export const LEAD_TABS: readonly FieldTab[] = [
  { href: LEAD, label: fr.advisor.tabs.team, icon: Users, object: "cocarde", exact: true },
  {
    href: `${LEAD}/planning`,
    label: fr.advisor.tabs.planning,
    icon: CalendarDays,
    object: "ephemeride",
  },
  {
    href: `${LEAD}/terrain`,
    label: fr.advisor.tabs.field,
    icon: MapIcon,
    object: "carte_routiere",
  },
  {
    href: `${LEAD}/resultats`,
    label: fr.advisor.tabs.results,
    icon: TrendingUp,
    object: "coupe",
  },
  {
    href: `${LEAD}/livre-dor`,
    label: fr.advisor.tabs.guestbook,
    icon: BookHeart,
    object: "plume",
  },
];

/** Pages communes : un responsable y garde son menu. */
const SHARED = ["/commercial/moi", "/commercial/aide", "/commercial/notifications", "/compte"];

/** Le menu du responsable, sur ses pages et sur les pages communes. */
export const isLeadView = (pathname: string, lead: boolean | undefined) =>
  startsWith(pathname, LEAD) ||
  (lead === true && SHARED.some((href) => startsWith(pathname, href)));

/** Accueil du conseiller ou du responsable. */
export const fieldHome = (lead: boolean | undefined) => (lead ? LEAD : SPACE_HOME.commercial);

/**
 * « Inscrire un artisan » (ADR 0427) : le geste qui rapporte, bouton posé sur l'accueil et le
 * terrain au téléphone, bouton en tête du menu sur ordinateur.
 */
export const COMMERCIAL_SIGNUP: NavItem = {
  href: "/commercial/inscrire",
  label: fr.advisor.tabs.signupLong,
  icon: UserPlus,
  also: ["/commercial/inscriptions"],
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
      // Carnet privé de chacun (F-481, ADR 0642).
      {
        href: "/pro/notes",
        label: fr.pro.space.notes,
        icon: StickyNote,
        object: "carnet",
        also: ["/pro/courriers"],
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
          "/pro/reprise",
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
  // Administration : ses rubriques dépendent des droits de chacun (components/admin/sections.ts).
  admin: [],
  // Conseillers et responsable : `COMMERCIAL_TABS` et `LEAD_TABS`, lus par `field-menu.tsx`.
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
  "notes",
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
  "planning",
  "en-tournee",
  "prospects",
  "tournee",
  "artisans",
  "resultats",
  "outils",
  "moi",
  "inscriptions",
  "inscrire",
  "contacts-chauds",
  "demarrer",
  "guide",
  "annonces",
  "aide",
  "equipe",
  "equipe/planning",
  "equipe/terrain",
  "equipe/resultats",
  "equipe/livre-dor",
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
    { href: "/commercial/moi", label: fr.advisor.me.title },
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

/** Ce que le menu de l'espace pro sait du compte : sa place dans l'équipe, le logiciel seul ou non. */
type NavAccount = Pick<ShellAccount, "teamPosition" | "software"> | null | undefined;

/** Liens du menu du compte ; dans l'espace pro, selon la place dans l'entreprise (ADR 0241). */
export function accountLinksFor(space: Space, account?: NavAccount) {
  return ACCOUNT_LINKS[space].filter(
    (link) =>
      (!link.team || !account?.teamPosition || teamCan(account.teamPosition, link.team)) &&
      !(account?.software && link.team === "storefront"),
  );
}

const startsWith = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export function isActive(item: NavItem, pathname: string): boolean {
  if (item.exact ? pathname === item.href : startsWith(pathname, item.href)) return true;
  return item.also?.some((href) => startsWith(pathname, href)) ?? false;
}

/** Option « Plans et appels d'offres » du logiciel seul : sa page tient lieu de Demandes. */
const SOFTWARE_TENDERS = {
  href: "/pro/demandes/appels-offres",
  label: fr.pro.software.nav.tenders,
  object: "planchette",
  badge: undefined,
} as const;

/** Logiciel seul (F-515) : ni demandes de particuliers, ni vitrine. */
function softwareItem(item: NavItem, options: readonly string[]): NavItem[] {
  if (item.team === "storefront") return [];
  if (item.team !== "requests") return [item];
  return options.includes("etudes") ? [{ ...item, ...SOFTWARE_TENDERS }] : [];
}

/** Rubriques d'un espace ; dans l'espace pro, chaque place voit celles de ses droits (ADR 0241). */
export function navFor(space: Space, account?: NavAccount): readonly NavSection[] {
  const position = account?.teamPosition;
  if (space !== "pro" || !position) return NAV[space];
  const keep = (item: NavItem) => !item.team || teamCan(position, item.team);
  const software = account.software;
  return NAV[space]
    .map((section) => ({
      ...section,
      items: section.items
        .filter(keep)
        .flatMap((item) => (software ? softwareItem(item, software.options) : [item])),
    }))
    .filter((section) => section.items.length > 0);
}

/** Rubriques de la barre du bas, sur téléphone (F-456, ADR 0619). */
export function barItems(
  space: "pro" | "exemples" | "client",
  account?: NavAccount,
): readonly NavItem[] {
  return navFor(space, account)
    .flatMap((section) => section.items)
    .filter((item) => item.bar)
    .sort((a, b) => a.bar! - b.bar!)
    .slice(0, 4);
}
