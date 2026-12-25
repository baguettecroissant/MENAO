# 0510 — Terrain du conseiller : carte par cadre, secteur, numéro introuvable (F-324)

Date : 19/12/2026 · Statut : accepté (5 améliorations validées après revue de l'espace de Lucas,
plus le zoom, l'aide intégrée et la recherche du numéro demandés en cours de route)

## Contexte

La carte « Terrain » chargeait les 500 premiers prospects du filtre **par ordre alphabétique des
communes** : Aiglun, Amirat, Andon, Antibes… Un conseiller de Nice ne voyait que l'arrière-pays de
Grasse. La liste « Ma zone » avait le même défaut. Le zoom (molette, trackpad, pincement) sautait
d'un niveau entier à chaque geste. « Aide et support » sortait le conseiller de son espace (page
publique /contact). « Trouver le numéro » répondait presque toujours « pas de numéro publié » :
Haiku, trois recherches, la seule raison sociale, et une vérification qui exigeait le nom exact dans
une page que les annuaires refusent souvent à notre robot.

## Décision

- **Carte chargée par cadre** : `commercial_prospect_map(filtre, recherche, codes APE, ouest, sud,
  est, nord)` renvoie le cadre, les compteurs (miens, libres, suivis par un collègue) et les points
  du cadre. Sans cadre : mes suivis (+0,02°), sinon ma zone, sinon la Côte d'Azur. Mes prospects
  restent un par un ; les autres aussi jusqu'à 600, puis une pastille par case d'une grille de
  14 colonnes. L'écran recharge 350 ms après le dernier geste et ignore les réponses dépassées ;
  toucher une pastille zoome de deux niveaux dessus. À l'écran, l'ADR 0544 réunit ensuite les points
  qui se toucheraient.
- **Zoom progressif** (`packages/core/src/market-map.ts`) : zoom fractionnaire (`zoomViewBy`),
  delta proportionnel au geste (`wheelZoomDelta` : 0,012 par pixel au pincement, 0,0025 à la
  molette, ±0,5 au plus), gestes Safari et pincement à deux doigts sur téléphone, tuiles du niveau
  entier le plus proche agrandies (`scaledTiles`).
- **Liste triée autour du secteur** : sans point « près de moi », `commercial_prospects` trie
  d'abord par tranche d'un kilomètre autour du centre de mes suivis (sinon de ma zone,
  `app.commercial_home_point`), puis commune et nom comme avant. « Miens » et « relances » gardent
  leur ordre par prochaine action.
- **Noms Sirene lisibles** : `sireneDisplayName` met en casse normale les noms tout en majuscules
  (petits mots en minuscules, sigles et formes juridiques gardés) partout dans l'espace commercial.
  La base garde le nom officiel.
- **« À faire » regroupé** : à partir de trois fins d'essai (ou trois dossiers bloqués), une seule
  ligne « n essais se terminent bientôt » qu'on déplie, à la place de la première ; l'ordre de la
  liste ne change pas.
- **Aide dans l'espace** : `/commercial/aide` (raccourcis vers le guide, les objections et la
  facturation, puis le formulaire de contact, adresse déjà remplie). Le menu, la page Outils et
  Bien démarrer y mènent ; le message arrive comme depuis /contact.
- **Recherche du numéro élargie** (`commercial-copilot`, `find_phone`) : Sonnet par défaut
  (`AI_COMMERCIAL_PHONE_MODEL` pour changer), 5 recherches, localisation France et commune. Le
  modèle reçoit **le nom commercial, la raison sociale, l'activité et l'adresse publique de
  l'établissement** (registre Sirene public) : c'est un écart assumé à la règle de l'ADR 0223, qui
  n'envoyait ni l'adresse ni le SIRET ; le SIRET et le téléphone restent exclus. Sources admises :
  site, fiche Google, Pages Jaunes (jamais un numéro de mise en relation), Facebook ou Instagram
  pro, annuaire officiel. Numéros surtaxés (08 sauf 0800-0805) écartés. Vérification : page lisible
  qui cite le numéro et le nom (correspondance assouplie : formes juridiques et mots creux retirés,
  deux mots sur trois suffisent pour un long nom) → « Trouvé » ; page refusée à notre robot →
  « Trouvé, à vérifier » avec sa source ; page lisible sans le numéro ou sans le nom → écarté.
  Sans résultat : liens « Sur Google » et « Sur Pages Jaunes » préremplis (nom et commune).
- **Petits défauts** : le titre d'onglet d'un écran quitté n'écrase plus celui de la page suivante
  (« Gains » sur Outils) ; le bouton « Appeler » des rendez-vous pris par Manon reste en haut à
  droite comme sur les autres lignes.

## Conséquences

- Plus de limite à 500 points ni de message « carte limitée » ; un appel léger à chaque arrêt du
  geste (environ 1 s sur 28 000 prospects).
- La recherche du numéro coûte un peu plus (Sonnet, 5 recherches) ; le plafond « numero » par
  conseiller et le plafond mensuel restent les mêmes.
- Tests : `packages/core/test/market-map.test.ts`, `sirene-name.test.ts`,
  `commercial-coach.test.ts` ; pgTAP 107 (nouvel ordre) et 256 (carte).
