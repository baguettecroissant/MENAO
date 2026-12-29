# ADR 0617 : l'espace artisan de l'appli suit celui du site

**Statut** : accepté (28/12/2026, F-455). Prolonge les ADR 0614 (« Établi ») et 0616 (espace simple).

## Contexte

Le site a été simplifié (F-454). L'appli gardait l'ancienne organisation : mêmes données, autres écrans,
autres mots. Un artisan qui passe du téléphone à l'ordinateur ne doit rien réapprendre.

## Décision

Chaque écran d'artisan de l'appli reprend la maquette validée pour le site : une chose à faire en haut,
le reste en lignes qui s'ouvrent, rien de retiré.

### Kit

- `fold.tsx` (`FoldGroup`, `FoldSection`, `FoldRow`, `Fold`) : les lignes, comme `components/pro/fold.tsx`
  du site. Un enfant qui ne rend rien laisserait un trait vide : la condition se pose dans la liste.
- `ProTopBar` et `ProMenuDrawer` : l'en-tête et le menu ☰, avec la plaque de l'entreprise. Les rubriques
  suivent les droits de l'équipe (`teamCan`, ADR 0240) ; la barre du bas aussi (`proTabs(position)`).
- « Moi » ne garde que le compte, la disponibilité et les exemples quand l'espace est ouvert : le menu mène
  au reste. Pendant l'inscription, sans menu, toutes les portes y restent.

### Couleurs communes aux deux espaces

L'appli n'a qu'un jeu de composants pour l'artisan et le particulier. Une pièce commune demande sa teinte :
`useInk()` (bleu nuit chez l'artisan, noir chez le client) et `useSheet()` (carte « Établi » ou rien).
`colors.ink` directement : écrans d'artisan seulement.

### Gestes

- `useReveal()` : une ligne ouverte en bas de l'écran remonte pour montrer son contenu.
- `useScreenEdges()` : sous le bandeau des exemples, l'écran ne laisse pas de marge vide.
- Une feuille ou un écran ne s'ouvre qu'une fois la feuille précédente fermée (`SHEET_CLOSED_MS`).

### Données gardées sur le téléphone

- Un onglet dont la forme des données change : augmenter `STORE_VERSION` (`screen-cache.ts`).
- Exemples ouverts ou quittés : `resetScreens()` remet les écrans à leur écran d'attente. Une lecture partie
  avant la bascule est refaite, jamais affichée.

### Formulaires

- Une dépense commence par la photo ; « Saisir à la main » ouvre les champs, la pièce tient alors en une ligne.
- Un enregistrement refusé ramène le premier champ en erreur sous les yeux (`useErrorReveal`, `ui/reveal.ts`) :
  posé dans les cadres de champs communs, rien à faire dans l'écran. Une feuille ne fait pas défiler la page
  restée derrière (`OffPage`).

## Aussi sur le site

- Les appels à rappeler de la secrétaire arrivent dans « À faire maintenant », en tête s'il y a une urgence.
- Le client n'est écrit qu'une fois sur la fiche d'un chantier.
- Dépenses : seules « À payer », « En retard » et « À classer » sont écrites dans la liste groupée.
- Mon niveau : le prochain objectif en grand ; les autres objectifs et les badges en lignes.
- « Mon entreprise » n'apparaît plus dans le menu du chef ni de l'ouvrier, pour qui la page est vide.
- L'aperçu de la fiche ne dit « assurance vérifiée » qu'une fois l'entreprise vérifiée.

## Jours fériés

`isPublicHoliday()` (`packages/core`), mêmes dates que `app.is_french_public_holiday()`. Les créneaux proposés
à un client les sautent, sur le site, dans l'appli et par la secrétaire. L'artisan peut toujours en choisir un
lui-même. Un nouveau fichier de `packages/core` lu par une Edge Function se déclare dans son `deno.json`.

## Conséquences

- Aucune dépendance native ajoutée ; les changements arrivent avec la prochaine version de l'appli.
- Une pièce commune modifiée se regarde aussi dans l'espace du client.
