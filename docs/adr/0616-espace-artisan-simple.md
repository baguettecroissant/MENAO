# 0616 — Espace artisan simplifié : une chose à faire par écran (F-454)

Date : 29/12/2026 · Statut : acceptée · Suite des ADR 0131, 0405, 0447, 0502, 0597 et 0614

## Contexte

« Établi » (ADR 0614) a donné à l'espace artisan la matière du site, mais ses pages restaient chargées :
le même chiffre à deux ou trois endroits, des blocs toujours ouverts, plusieurs boutons bleus. Demande :
« simple visuellement, fluide et facile pour l'artisan », sans retirer aucune fonction. Les maquettes
avant / après de neuf écrans ont été validées, avec la barre du bas et deux ajouts.

## Décision

### Quatre règles, pour chaque écran

1. **Une chose à faire, en haut**, avec le seul bouton bleu de la page.
2. **Le reste en lignes** : icône, titre, résumé de ce qu'il y a dedans, chevron. Rien n'est retiré,
   tout se lit sans ouvrir. Briques : `components/pro/fold.tsx` (`FoldGroup`, `Fold`, `FoldRow`,
   `FoldLine`), posées sur `<details>` : le contenu reste monté, une saisie commencée n'est pas perdue.
   `HashFold` s'ouvre quand l'adresse vise son ancre.
3. **Un chiffre une seule fois.**
4. **Des mots d'artisan** : des jours au-delà de 99 h, « À la main », « Voir le devis ».

### Téléphone : barre du bas

Accueil, Demandes, « + », Chantiers, Argent (`workbench-bar.tsx`), comme l'appli. Les autres rubriques
restent dans le menu ☰, avec le compte. « + » ouvre les gestes courants et Manon, dont le portrait passe
dans l'en-tête. Un écran qui porte son propre bouton collé en bas pose `data-dock` : la barre s'efface.

### Écrans

- **Accueil** : la prochaine chose à faire, la journée, le mois, puis les nouvelles.
- **Demande** : ce que dit le client, « Fixer un rendez-vous », le reste en lignes.
- **Chantiers** : rangés par ce qu'ils attendent (`groupChantiers`, core), puis à venir, en cours, finis.
- **Fiche d'un chantier** : l'étape et son geste ; `?onglet=dossier` et `?onglet=argent` ouvrent leur ligne.
- **Argent** : ce qui doit rentrer, les mois en barres, les devis à relancer.
- **Devis** : les lignes et le total. Enregistrement automatique, donc plus de bouton « Enregistrer » ;
  marge, remise, retenue et conditions en lignes.
- **Mon entreprise, Mes papiers, Mes disponibilités** : l'état d'abord, le réglage au toucher.
- Listes (devis, factures, dépenses, clients, demandes) : par groupe ou par mois, une seule colonne.
- Bibliothèque : départ en deux étapes. Manon, vitrine, équipe, comptable, formule : une ligne par réglage.

### Deux ajouts

- **Relancer un devis d'un toucher** (Argent, fiche du chantier). `artisan_remind_quote()` écrit le même
  e-mail que la relance automatique (ADR 0183, 0480). Une relance au plus tous les 3 jours, automatique
  ou à la main ; la relance à la main remplace l'automatique. Le propriétaire du compte seulement.
  Tant que la migration n'est pas installée, le bouton n'apparaît pas et le devis s'ouvre comme avant.
- **Dicter une nouvelle de chantier** : le micro de la dictée (ADR 0611) dans « Suivi du chantier ». Le
  texte se relit avant d'être publié, rien ne part tout seul.

## Largeurs

À côté du menu, un iPad couché (1 024 px) ne laisse que 744 px : deux colonnes à partir de `xl`, ou par
requête de conteneur (`@4xl`), **jamais `lg`**. En dessous, une seule colonne.

## Corrigé au passage

- Un chef d'équipe voyait « Ce mois-ci : 0,00 € » et « Devis à envoyer », qui le ramenait à l'accueil :
  ni l'un ni l'autre sans le droit « argent » (ADR 0240).
- Une adresse saisie avec sa ville l'affichait deux fois (`addressLine`).
- « Mon équipe » affichait « Mon entreprise » après une lecture ratée (`mustRead`).

## Conséquences

- Un nouvel écran de l'espace artisan suit les quatre règles et réutilise `fold.tsx`.
- Un `Fold` fermé cache son contenu : ce qui demande une réponse va dans la chose à faire ou dans le
  résumé de la ligne, jamais seulement à l'intérieur.
- L'appli suit avec les mêmes règles de `packages/core` (lot suivant).
