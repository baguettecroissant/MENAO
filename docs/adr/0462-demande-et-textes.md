# ADR 0462 — Demande et textes (F-266, lot 5 du test de A à Z)

Date : 09/12/2026 · Statut : accepté

## Contexte

Le test de A à Z a relevé des textes mal accordés (« de Antibes », « de Anthony », « s'il »
pour une artisane), une urgence déclenchée par « pas urgent », des titres de demande faits de la
description entière, une demande directe qui reprenait le discours de la recherche (« jusqu'à 3
artisans »), un lien « Voir la fiche » qui ne menait pas à la fiche publique, un lot frère resté
« Nouvelle » chez l'artisan qui avait signé l'autre métier, et des réponses proposées par Clara
terminées par « ? » même quand elles affirment.

## Décisions

1. **Élision partagée** : `packages/core/src/french.ts` (autonome, chargé aussi par Deno via les
   e-mails) fournit `deMot`, `queMot`, `deLieu` et `aLieu` (« d'Antibes », « du Cannet », « au
   Cannet », h aspiré géré). Les textes du site, de l'appli et des e-mails passent par elles.
2. **Tournures neutres** quand le genre n'est pas connu : « Nous prévenons Nolwenn », « en cas
   d'empêchement », accords au singulier quand la demande ne va qu'à une personne.
3. **Urgence niée** : `detectUrgency` ignore un mot d'urgence précédé d'une négation (« pas »,
   « rien de », « sans »…) ; la consigne de l'IA d'analyse le dit aussi, avec trois cas
   d'évaluation.
4. **Titre court** : `shortTitle` (core, autonome) garde la première phrase du résumé et la coupe
   à une articulation naturelle au-delà de 60 caractères. Cartes, notifications et e-mails
   l'utilisent ; la fiche de la demande garde le texte entier.
5. **Demande directe** : la recherche en mode direct ne propose ni métiers ni liste d'artisans et
   va droit au formulaire d'envoi ; les textes comptent les personnes distinctes (le même artisan
   pour deux métiers reste une seule personne).
6. **Lot frère fermé** (P2-58) : à la signature d'un devis, les demandes encore « envoyée » du
   même artisan sur les autres métiers du même chantier passent à « annulée », sans notification
   (trigger `chantiers_close_sibling_lots`).
7. **Propreté du chantier** affichée sur la fiche, à part de la note (elle reste hors du score,
   ADR 0091).
8. **Clara** : les réponses proposées ne prennent « ? » que si elles sont des questions ; pour un
   prix, elle renvoie au guide MENAO publié qui en parle (adresse cliquable), sans chiffre inventé.
9. **Mon logement** : appartement ou maison repris du logement principal quand la description ne
   le dit pas.

## Non retenu

- Métiers au féminin (« Climaticienne ») : aucune donnée de genre en base ; à décider.
- Propreté dans le score : hors du score par conception (ADR 0091).

## Conséquences

- Après fusion : `db push` des migrations 20261210110000 et 20261210110100 sur staging, déploiement
  de `analyze-need`, `client-assistant` et `notify`, puis du site.
