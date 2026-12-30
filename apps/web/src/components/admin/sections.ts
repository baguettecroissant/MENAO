import { teamAllows, type TeamAccess, type TeamNeed } from "@menao/core";
import type { ObjectName } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";

const t = fr.admin.sections;

export type AdminTab = {
  href: string;
  /** Vue de la page ouverte par l'onglet (`?vue=`). */
  view?: string;
  label: string;
  /** Ce que demande l'onglet, s'il demande autre chose que sa rubrique. */
  need?: TeamNeed;
  /** Autres pages de l'onglet, où le titre et les onglets restent en tête. */
  pages?: readonly string[];
  /** Autres débuts d'adresse de l'onglet (ses fiches). */
  also?: readonly string[];
};

export type AdminSection = {
  id: string;
  label: string;
  intro: string;
  object: ObjectName;
  need: TeamNeed;
  tabs: readonly AdminTab[];
};

/**
 * Les huit rubriques de l'administration (F-479, ADR 0640) : vingt pages rangées en onglets, chacune
 * à son adresse d'avant. Le menu, la barre du téléphone et la tête de page viennent tous d'ici ;
 * chacun ne voit que ce que ses droits ouvrent.
 */
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  {
    id: "accueil",
    label: t.home,
    intro: "",
    object: "cafe",
    need: true,
    tabs: [{ href: "/admin", label: t.home, also: ["/admin/activite", "/admin/recherche"] }],
  },
  {
    id: "a-traiter",
    label: t.tasks,
    intro: t.tasksIntro,
    object: "sonnette",
    need: true,
    tabs: [{ href: "/admin/a-traiter", label: t.tasks, also: ["/admin/tickets"] }],
  },
  {
    id: "artisans",
    label: t.artisans,
    intro: t.artisansIntro,
    object: "casque",
    need: ["artisans"],
    tabs: [
      { href: "/admin/artisans", label: t.tabs.all },
      {
        href: "/admin/artisans/inscriptions",
        label: t.tabs.signups,
        pages: ["/admin/appels"],
      },
      {
        href: "/admin/conformite",
        label: t.tabs.documents,
        pages: ["/admin/conformite/echeances", "/admin/conformite/controles"],
      },
      { href: "/admin/objectifs", label: t.tabs.targets, need: ["artisans", "croissance"] },
      { href: "/admin/secretaire", label: t.tabs.secretary },
    ],
  },
  {
    id: "clients",
    label: t.clients,
    intro: t.clientsIntro,
    object: "cles",
    need: ["clients"],
    tabs: [
      { href: "/admin/demandes", label: t.tabs.requests },
      { href: "/admin/chantiers", label: t.tabs.chantiers },
      { href: "/admin/personnes", label: t.tabs.people },
    ],
  },
  {
    id: "croissance",
    label: t.growth,
    intro: t.growthIntro,
    object: "cible",
    need: ["croissance"],
    tabs: [
      { href: "/admin/tour-de-controle", label: t.tabs.coverage },
      // Une vue de la tour de contrôle, à sa place dans les onglets.
      { href: "/admin/tour-de-controle", view: "campagnes", label: t.tabs.campaigns },
      { href: "/admin/marche", label: t.tabs.market },
      {
        href: "/admin/lancement",
        label: t.tabs.launch,
        pages: ["/admin/lancement/chiffres", "/admin/lancement/codes", "/admin/lancement/rythme"],
      },
    ],
  },
  {
    id: "commerciaux",
    label: t.sales,
    intro: t.salesIntro,
    object: "megaphone",
    need: ["commerciaux"],
    tabs: [
      { href: "/admin/commerciaux", label: t.tabs.advisors },
      { href: "/admin/candidats", label: t.tabs.candidates },
      { href: "/admin/partenaires", label: t.tabs.partners },
      { href: "/admin/parrainages", label: t.tabs.referrals },
    ],
  },
  {
    id: "argent",
    label: t.money,
    intro: t.moneyIntro,
    object: "terminal",
    need: ["argent"],
    tabs: [
      {
        href: "/admin/abonnements",
        label: t.tabs.subscriptions,
        pages: ["/admin/abonnements/recharges", "/admin/abonnements/factures"],
      },
      { href: "/admin/paiements", label: t.tabs.payments },
      { href: "/admin/a-verser", label: t.tabs.payouts },
    ],
  },
  {
    id: "reglages",
    label: t.settings,
    intro: t.settingsIntro,
    object: "carnet",
    need: ["reglages"],
    tabs: [
      { href: "/admin/reglages/equipe", label: t.tabs.team, need: "direction" },
      { href: "/admin/reglages", label: t.tabs.platform },
      { href: "/admin/referentiels", label: t.tabs.references },
      { href: "/admin/journal", label: t.tabs.journal },
      {
        href: "/admin/technique",
        label: t.tabs.technical,
        pages: ["/admin/technique/notifications", "/admin/technique/factures-electroniques"],
      },
    ],
  },
];

export const TASKS_HREF = "/admin/a-traiter";

export const tabHref = (tab: AdminTab) => (tab.view ? `${tab.href}?vue=${tab.view}` : tab.href);

const under = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const roots = (tab: AdminTab) => [tab.href, ...(tab.pages ?? [])];

/** Rubrique et onglet d'une adresse : l'adresse la plus précise l'emporte. */
export function adminPlace(
  pathname: string,
  view: string | null = null,
): { section: AdminSection; tab: AdminTab } | null {
  let found: { section: AdminSection; tab: AdminTab; size: number } | null = null;
  for (const section of ADMIN_SECTIONS) {
    for (const tab of section.tabs) {
      if (tab.view && tab.view !== view) continue;
      for (const href of [...roots(tab), ...(tab.also ?? [])]) {
        const here = href === "/admin" ? pathname === href : under(pathname, href);
        const size = href.length + (tab.view ? 1 : 0);
        if (here && size > (found?.size ?? 0)) found = { section, tab, size };
      }
    }
  }
  return found;
}

/** Page d'onglet : le titre de la rubrique et ses onglets sont en tête. Pas sur une fiche. */
export const isTabPage = (pathname: string) =>
  ADMIN_SECTIONS.some(
    (section) =>
      section.tabs.length > 1 && section.tabs.some((tab) => roots(tab).includes(pathname)),
  );

export const tabsFor = (section: AdminSection, access: TeamAccess) =>
  section.tabs.filter((tab) => teamAllows(access, tab.need ?? section.need));

/** Rubriques ouvertes à un membre de l'équipe, chacune sur son premier onglet ouvert. */
export function adminMenu(access: TeamAccess): (AdminSection & { href: string })[] {
  return ADMIN_SECTIONS.flatMap((section) => {
    const [first] = teamAllows(access, section.need) ? tabsFor(section, access) : [];
    return first ? [{ ...section, href: first.href }] : [];
  });
}
