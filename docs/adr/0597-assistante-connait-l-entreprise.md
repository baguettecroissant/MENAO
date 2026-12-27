# ADR 0597 : l'assistante connaît aussi les appels d'offres, les prix et l'entreprise (F-429)

- Statut : accepté
- Date : 2026-12-27

## Contexte

L'assistante personnelle (F-422, ADR 0590) lisait les demandes, les chantiers, l'agenda, les
messages, l'argent, les appels et les avis. Trois questions courantes restaient sans réponse :
« qu'est-ce que je dois rendre à l'architecte ? », « combien je prends pour ça ? » et « c'est quoi
mon numéro de décennale ? ». Elle devait connaître tout l'espace de l'artisan.

## Décision

- **Trois lectures de plus**, réservées au patron comme les écrans qu'elles reprennent :
  - `voir_appels_offres` : les dossiers et leur date de remise ; un dossier en entier (total, lots,
    postes sans prix, pièces) ou les postes qui portent un mot ;
  - `trouver_prix` : ses ouvrages, ses anciens devis, puis la bibliothèque MENAO à ses tarifs, avec
    le montant et le temps pour une quantité donnée ;
  - `voir_entreprise` : identité, papiers et échéances, métiers, zone, tarifs, demandes du mois,
    équipe.
- **Les appels d'offres à rendre entrent dans la situation du jour** : elle peut les citer d'elle-même
  quand on lui demande ce qui presse.
- **Lectures existantes complétées** : la rentabilité d'un chantier (celle de l'écran Argent) dans
  « voir un chantier » et « voir l'argent » ; les dépenses, avec leur total, et les appels d'offres
  dans la recherche.
- **Aucun calcul par le modèle** : totaux de `tenderTotals`, marge de `chantierProfit`, montant d'une
  quantité de `lineTotalHtCents`. Les textes sont écrits et testés dans `packages/core`
  (`space-agent-company.ts`).
- **Une seule recherche de prix** : celle du chat des plans (`plan-chat/library.ts`, ADR 0557).
- **Session de la personne pour ses données** ; les droits du serveur ne servent qu'à la bibliothèque
  MENAO, commune à tous, et aux réglages de chiffrage de cette entreprise.

## Conséquences

- Rien ne s'écrit dans un appel d'offres depuis l'assistante : le chat du dossier (ADR 0557) garde
  ce rôle, avec son contrôle ligne par ligne.
- Dans l'application, qui n'a pas d'écran d'appel d'offres, elle répond sans proposer de l'ouvrir.
- L'espace d'exemples montre deux réponses de plus : un appel d'offres à rendre et un prix.
