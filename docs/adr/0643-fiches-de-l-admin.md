# 0643 — Les fiches de l'admin : une tête, des onglets, les mêmes cartes

- Date : 2026-12-30
- Statut : acceptée
- Fonctionnalité : F-482 (suite de F-479, ADR 0640)

## Contexte

Le nouvel admin (ADR 0640) avait refait l'accueil, les rubriques et les listes. Les fiches ouvertes
depuis ces listes gardaient l'ancien dessin : onglets soulignés sans repère, petits textes, longues
suites de « non renseigné », formulaires de blocage toujours ouverts. La direction a demandé de
refaire les onglets du dossier artisan et, si utile, le reste.

## Décision

- **Mêmes briques partout** (`components/admin/fiche.tsx`) : tête (objet ou photo, nom, étiquettes,
  coordonnées, boutons Appeler et Écrire), onglets, deux colonnes, cartes, faits, chiffres, volets.
  Artisan, personne, chantier, demande, message, conseiller, partenaire et candidat les utilisent.
- **Un onglet dit ce qu'il contient avant le clic** : objet, nom, une ligne d'état (« 5 documents
  vérifiés sur 5 », « 10 inscrits ») et un compteur seulement s'il reste quelque chose à faire.
- **Conseiller et partenaire passent en onglets** : leurs fiches empilaient sept à dix cartes.
  L'onglet est dans l'adresse (`?onglet=`) ; après une action, on revient sur celui où elle a eu lieu.
- **Ce qui manque tient sur une ligne**, à la fin de la carte (« Non renseigné : … »).
- **Retirer, bloquer, radier, annuler une prime** : le formulaire attend derrière un volet fermé.
  Rétablir reste visible. Motifs, confirmations et droits ne changent pas.
- Sur grand écran, la liste à côté de la fiche reprend les lignes de l'accueil.

## Conséquences

- Aucune fonction retirée, aucune migration, aucun droit modifié : seul l'affichage change.
- `DetailSection` et `InfoList` restent et délèguent aux nouvelles briques.
- Les tests de bout en bout ouvrent l'onglet ou le volet avant d'agir.
