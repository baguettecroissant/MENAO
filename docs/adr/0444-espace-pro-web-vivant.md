# ADR 0444 — Espace pro « vivant » sur le site (lot 102)

- Statut : accepté le 07/12/2026 (maquette lot 102 validée : « cest validé, code-le »).
- Fonctionnalité : F-246. Reprend sur le site l'ADR 0443 (espace artisan vivant dans l'appli) et
  s'appuie sur les ADR 0413-0416 (navigation sans serveur de l'espace pro) et 0440 (grand écran).

## Contexte

Après le lot 101, l'appli montrait la journée de l'artisan, les étapes en couleur et l'argent du
mois face au mois précédent entier. Le site gardait l'ancien accueil (bandeau de chiffres, listes
empilées, « +4 910 € par rapport à la même période »), des demandes et chantiers en lignes sans
photo, et pas de vue d'ensemble de l'argent. Deux espaces pour le même artisan, deux langages.

## Décision

1. **Mêmes règles que l'appli** : étapes (`ARTISAN_STAGES`, `artisanStage`), délai de réponse
   (`responseWindow`), journée (`artisanDay`), barres (`revenueBars`), mois précédent entier
   (`monthAgainstPrevious`, `previousMonthCents`), vue d'ensemble (`moneyEnsemble`), échéancier
   (`scheduleStatus`) : tout vient de `packages/core`, rien n'est recalculé dans les écrans.
2. **Couleurs des étapes dans `@menao/ui-tokens`** (`STAGE_COLORS`), partagées par le site et
   l'appli, contrastes AA vérifiés par test (signé et clôture foncés pour passer 4,5:1).
3. **Kit commun du site** `components/pro/live/` : pastille et barres d'étape, frise des six
   étapes, tuile du métier (quand il n'y a pas de photo), anneau du délai, barres des mois.
4. **Accueil « ma journée »** : carte du chantier du jour (photo signée du fil, sinon le
   prochain rendez-vous, sinon la demande la plus pressée), journée heure par heure avec la ligne
   « maintenant », « À faire maintenant » en cartes (quatre, puis « Tout voir »), « Ce mois-ci »
   et « À surveiller » (document qui expire avec sa date, niveau et récompense suivante, dernier
   avis sans réponse). Chantiers en cours, devis en attente et chiffre d'affaires de l'année
   quittent l'accueil pour leurs pages. « Mon grade MENAO » devient « Mon niveau ».
5. **Demandes** : cartes avec vignette, budget, distance et anneau ; en très grand écran (1 536 px et plus), la liste
   et l'aperçu de la demande côte à côte, avec les boutons de réponse.
6. **Chantiers** : cartes photo, filtres comptés ; fiche avec bandeau photo, frise des six étapes
   et échéancier en barres.
7. **Argent** : nouvelle adresse `/pro/argent`, onglet « Vue d'ensemble » en premier (encaissé du
   mois, barres, à venir, en attente, soldes, marge du mois, devis récents, chiffre d'affaires de
   l'année) et carte « Paiement reçu » quand un paiement arrive depuis la dernière visite
   (confettis seulement sans réduction des animations).
8. **Météo** : aucune mention tant que la clé Météo-France n'est pas posée.

## Conséquences

- Le site et l'appli parlent le même langage ; une règle changée dans `packages/core` change les
  deux.
- Les photos restent dans des buckets privés, lues par liens signés d'une heure (règle 8) ; pas
  d'optimisation d'image payante (règle 13).
- Aucune migration : les données (photo, métier, budget, distance) sont déjà renvoyées par
  `artisan_inbox` et `artisan_chantiers` depuis le lot 101.
