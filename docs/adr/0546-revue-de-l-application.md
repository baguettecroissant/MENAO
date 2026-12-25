# 0546 — Application : revue de tous les écrans, vrais objets et petits téléphones (F-376)

Date : 25/12/2026

## Contexte

Tous les écrans de l'application (environ 130, particulier et artisan) ont été regardés un par un, au format d'un
iPhone (402 × 874) puis d'un petit Android (360 × 740). Les écrans d'entrée avaient déjà la nouvelle identité
(ADR 0537) ; ceux de travail étaient bons, avec trois défauts qui revenaient :

- des dessins au trait, des halos flous et des icônes de marteau là où le site montre de vrais objets ;
- des textes mal coupés (« 1er » écrit « 1 », « ! » seul à la ligne, téléphones en `+336…`) ;
- sur un petit écran, des boutons et des montants coupés au milieu d'un mot.

## Décision

- **La baie, à l'heure qu'il est**, ouvre les deux accueils : la ville et la mer du site, à l'aube, le jour, le soir
  ou la nuit. L'ordre de la page ne change pas (ADR 0437 à 0439) : bonjour, saisie, exemples, invitation, métiers.
- **Les outils du métier remplacent la photo absente** sur un chantier, une demande ou un devis, et les icônes de la
  rangée « Par métier » (la prise de l'électricien, la truelle du maçon, les tuiles du couvreur).
- **Un vrai objet par situation** : éphéméride pour un rendez-vous, terminal pour un paiement, clés pour le logement,
  combiné pour chaque voix de la secrétaire, cartes pour l'invitation, photos du t-shirt et de la tenue offerts. Les
  dessins au trait disparaissent de l'application et de `packages/ui-tokens`.
- **La fiche du chantier du particulier** dit ce qui se passe : couverture du métier ou photo, prochaine étape
  seulement tant que le chantier avance, journal lisible.
- **Rien n'est coupé à 360 points** : les onglets prennent la largeur de leur mot, deux boutons côte à côte passent à
  la ligne au lieu de se couper, les montants gardent leurs centimes.
- « En congés » remplace « Disponible » sur la fiche d'un artisan absent, dans l'application et sur le site.

## Technique

- `firstOfMonth` et `frenchSpacing` sont dans `packages/core/src/french.ts` : le site et l'application partagent la
  même règle. Les textes de l'application passent une fois par `withFrenchSpacing` au démarrage (3 ms).
- `useNarrow` (`src/lib/use-narrow.ts`) dit si l'écran est étroit ; c'est la seule règle de largeur de l'application.
- Images en WebP, 1,8 Mo en tout ; aucune dépendance de plus. Une image qui remplit son cadre a toujours une largeur
  et une hauteur : sans elles, elle prend sa taille naturelle.
- Android : icône à une seule couleur pour les thèmes du système (`monochromeImage`).
- `public/assistant/secretaire/*.webp` reste sur le site : les applications déjà installées y chargent encore les
  anciens portraits de la secrétaire.

## Limites

- Aucun appel au serveur ni aucune règle n'a changé ; toujours aucune formule ni achat dans l'application (règle 10).
- Contrôlé sur la version web de l'application et dans le simulateur d'iPhone ; pas d'émulateur Android sur ce Mac.
- L'éditeur de devis sera repris à part : chaque ligne y porte trop de boutons sur un petit écran.
- Visible sur les téléphones à la prochaine version envoyée aux magasins d'applications.
