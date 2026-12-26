# ADR 0572 : l'en-tête d'un appel d'offres tient sur peu de lignes au téléphone (F-403)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Sur un téléphone, l'en-tête d'un dossier de plans (retour, titre, pastilles, deux gros boutons, étapes,
liens des DPGF, bande de chiffres) prenait environ 600 px sur 844. L'artisan devait faire défiler
l'écran avant de voir la première pièce ou le premier poste.

## Décision

Sous 640 px de large :

- « Demander » (le chat) et « Modifier » (un crayon) passent sur la ligne du retour ;
- la pastille « Depuis les plans » disparaît : les étapes du parcours le montrent déjà ;
- la bande des chiffres lus devient une seule ligne de texte ;
- les espaces entre les blocs se resserrent.

Les noms lus par un lecteur d'écran ne changent pas : « Demander à MENAO », « Modifier ». Au-dessus de
640 px, rien ne bouge.

## Conséquences

Aucun texte nouveau, aucune donnée nouvelle. La page d'exemple publique reprend le même en-tête.
