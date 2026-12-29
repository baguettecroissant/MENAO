# ADR 0624 : l'espace des conseillers dans la famille « Établi »

- **Statut** : acceptée
- **Date** : 29 décembre 2026
- **Fonctionnalité** : F-462 (suite de F-452, ADR 0614, et de l'ADR 0427)

## Contexte

Les pages des conseillers avaient déjà les cartes et les vrais objets, mais leur menu d'ordinateur
restait blanc à icônes. Au téléphone, la loupe, la cloche et le compte flottaient sur la page : ils
recouvraient le bandeau de la démonstration et suivaient le défilement.

## Décision

- Le menu d'ordinateur reprend `.wk` : « Inscrire un artisan » en tête, puis un objet par rubrique
  (Accueil, Terrain, Gains, Outils), le compte, l'aide et la cloche en bas.
- Au téléphone, la loupe, la cloche et le compte sont posés à côté du titre et défilent avec la page,
  comme chez l'artisan (ADR 0619) et le particulier (ADR 0622). La barre du bas garde ses cinq places.
- Les titres de page ont la même taille et la même graisse que dans l'espace artisan.

Aucune rubrique ni aucune fonction ne change. Seul le back-office garde l'ancien menu (`SidebarContent`).
