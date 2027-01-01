// Contrôle du plan de l'espace artisan (F-499, ADR 0659), lancé par la CI : l'assistant ne sait dire
// où se trouve une chose que si packages/core/src/space-map.ts suit les écrans. Échoue quand une page
// de l'espace n'y figure pas, quand une adresse du plan n'existe plus, ou quand un bouton cité a
// changé de nom dans les textes du site ou de l'application.
import { readdirSync, readFileSync } from "node:fs";
import { SPACE_PLACES, spaceMapText } from "../packages/core/src/space-map.ts";

const root = new URL("..", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const files = (path) => readdirSync(new URL(path, root), { recursive: true }).map(String);
const places = Object.entries(SPACE_PLACES);
const faults = [];

/** Pages du site qui ne sont pas une destination à elles seules, et par où l'on y vient. */
const WEB_INSIDE = {
  "/pro/argent/solde/compte": "solde, « Changer »",
  "/pro/depenses/[id]/modifier": "la dépense",
  "/pro/entreprise/documents/assureur": "documents",
  "/pro/entreprise/formule/arreter": "formule",
  "/pro/entreprise/formule/contrat": "formule",
  "/pro/entreprise/formule/reglement": "formule",
  "/pro/entreprise/paiements/stripe": "paiements",
  "/pro/demandes/appels-offres/[id]/demander": "l'appel d'offres",
  "/pro/mon-profil": "ancienne adresse, redirigée",
  "/pro/paiements": "ancienne adresse, redirigée",
  "/pro/suivi": "ancienne adresse, redirigée",
};
const APP_INSIDE = {
  "/pro-appel": "l'appel du point, quand l'assistant sonne",
  "/pro-assureur": "documents",
  "/pro-avant-apres": "le chantier",
  "/pro-bienvenue": "inscription",
  "/pro-cadeau": "cadeau du filleul, sur le premier écran du compte",
  "/pro-choisir": "bouton du milieu",
  "/pro-clients": "client à choisir ou à créer",
  "/pro-courrier": "le courrier",
  "/pro-document": "documents",
  "/pro-dossier-envoye": "inscription",
  "/pro-facture-libre": "factures",
  "/pro-formule": "formule, jamais proposée dans l'application",
  "/pro-formule-arreter": "formule, jamais proposée dans l'application",
  "/pro-inscription": "inscription",
  "/pro-ma-fiche": "fiche",
  "/pro-note": "la note",
  "/pro-paiement-recu": "le règlement",
  "/pro-prepare": "ce que l'assistant a préparé",
  "/pro-recompense": "grade",
  "/pro-relances-devis": "reglages_conditions",
  "/pro-secretaire-appel": "l'appel",
  "/pro-signature-sur-place": "le devis",
  "/pro-situation": "le chantier",
  "/pro-ticket": "le chantier",
  "/pro-reglages-devis": "reglages_prix, reglages_conditions, reglages_document",
  "/pro-agenda/bloquer": "bloquer_creneau",
  "/pro/agenda": "onglet : agenda",
  "/pro/demandes": "onglet : demandes",
  "/pro/devis": "onglet : devis",
  "/pro/messages": "onglet : messages",
  "/pro/nouveau": "bouton du milieu",
};

const bare = (address) => address.split(/[?#]/)[0];
const pages = (list, base, suffix) =>
  list
    .filter((f) => f.endsWith(suffix) && !f.includes("_layout"))
    .map((f) => base + `/${f.slice(0, -suffix.length)}`.replace(/\/\([^)]+\)/g, ""))
    .map((p) => p.replace(/\/(?:page|index)?$/, "") || "/");

const webPages = new Set(pages(files("apps/web/src/app"), "", "page.tsx"));
const space = pages(files("apps/web/src/app/pro/(espace)"), "/pro", "page.tsx");
const appPages = new Set(pages(files("apps/mobile/app"), "", ".tsx"));
// Une fiche précise (« [id] ») s'ouvre par son repère, pas par le plan.
const single = (p) => /\[[^\]]+\]/.test(p);

const covers = (known, inside, list, where) => {
  for (const page of list) {
    if (!known.has(page) && !inside[page] && !single(page)) {
      faults.push(`${where} : ${page} n'est pas dans le plan (space-map.ts)`);
    }
  }
};
const web = new Set(places.map(([, p]) => bare(p.href)));
const app = new Set(places.flatMap(([, p]) => (p.route ? [bare(p.route)] : [])));
covers(web, WEB_INSIDE, space, "Site");
covers(
  app,
  APP_INSIDE,
  [...appPages].filter((p) => /^\/pro(?:[-/]|$)/.test(p)),
  "Application",
);
for (const [key, p] of places) {
  if (!webPages.has(bare(p.href))) faults.push(`${key} : ${p.href} n'existe plus sur le site`);
  if (p.route && !appPages.has(bare(p.route))) {
    faults.push(`${key} : ${p.route} n'existe plus dans l'application`);
  }
}

// Noms cités entre guillemets : tels qu'affichés.
const plain = (s) => s.replace(/\\u00a0|\u00a0|\u202f/g, " ").replace(/\\u2019|’/g, "'");
const texts = {
  site: plain(read("apps/web/src/i18n/fr.ts")),
  application: plain(read("apps/mobile/src/i18n/fr.ts")),
};
// Textes communs au site et à l'application, écrits une seule fois dans packages/core.
const shared = plain(read("packages/core/src/visit-call-texts.ts"));
texts.site += shared;
texts.application += shared;
const quoted = (s) => [...plain(s).matchAll(/«\s([^»]+?)\s»/g)].map((m) => m[1]);
const missing = (label, where) =>
  !texts[where].includes(label) && !texts[where].includes(label.replace(/\d+ .*/, "${"));
for (const [key, p] of places) {
  for (const label of quoted(p.site)) {
    if (missing(label, "site")) faults.push(`${key} : « ${label} » n'est plus affiché sur le site`);
  }
  if (p.appli !== null) {
    for (const label of quoted(p.appli ?? p.site)) {
      if (missing(label, "application")) {
        faults.push(`${key} : « ${label} » n'est plus affiché dans l'application`);
      }
    }
  }
}
for (const label of quoted(spaceMapText())) {
  if (missing(label, "site") && missing(label, "application")) {
    faults.push(`« ${label} », cité par le plan, n'est affiché nulle part`);
  }
}

if (faults.length > 0) {
  console.error([...new Set(faults)].join("\n"));
  process.exit(1);
}
console.log(`Plan de l'espace : ${places.length} écrans, à jour.`);
