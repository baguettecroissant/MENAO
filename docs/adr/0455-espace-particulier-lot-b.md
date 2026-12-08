# ADR 0455 — Espace particulier rangé, lot B (maquette du lot 107)

- Statut : accepté le 08/12/2026 (« maquette validée, code le lot B »).
- Fonctionnalité : F-258, suite du check-up (ADR 0454, lot A).

## Contexte

Le check-up de l'espace particulier a relevé 10 points de rangement (points 13 à 22) : chiffres
en double, plusieurs noms pour la même page, trois façons de démarrer un chantier, compteurs qui
répètent les filtres, notifications en double, rubrique « Application » qui ne mène qu'à
« Bientôt ». La maquette du lot 107 les règle. L'utilisateur a aussi demandé le voile bleu et
crème de l'espace pro (F-250) sur l'espace particulier du site, comme dans l'appli.

## Décision

1. **Accueil** : le bandeau garde le nombre de choses à faire, sans pastille « N chantiers en
   cours » (déjà dans l'onglet). « À faire » devient une liste compacte, toutes les lignes
   visibles : quoi faire et pour qui, le détail, l'action. **L'argent d'abord** :
   `CLIENT_TODO_KINDS` passe à acompte, démarrage, solde, devis, réception, levée, avis (même
   ordre dans l'appli, qui lit la même liste). Deux tuiles seulement : prochain passage (avec
   l'artisan et le chantier) et déjà payé. Les demandes en attente ne s'affichent plus que sous
   l'onglet « Demandes ».
2. **Un seul nom** : « Accueil » (retours du devis et de la fiche, titre de l'onglet du
   navigateur), « Démarrer un chantier » pour démarrer (page de la demande préparée au
   téléphone comprise).
3. **Une seule façon de démarrer** : la recherche du haut est retirée ; reste le bouton
   « Démarrer un chantier ». Sur ordinateur, la barre du haut du particulier devient
   transparente, sans rubrique.
4. **Mes documents** : plus de compteurs, les filtres portent déjà le nombre.
5. **Fiche du chantier** : « Votre projet » seulement dans le dossier ; **échéancier daté** :
   chaque tranche du devis signé avec sa part, son montant, « Payé le … » ou ce qui la déclenche
   (date de démarrage prévue si connue, « après la signature du PV »), calculé par
   `scheduleStatus` comme sur la fiche de l'artisan. Ancien affichage gardé pour les devis sans
   échéancier enregistré.
6. **Mes artisans** : « Redemander un devis » sur chaque carte, avec Écrire et Chantier.
7. **Notifications** : un seul formulaire « Mes e-mails » (suivi, rappels, actualités) et un
   seul « Enregistrer » ; les notifications d'un même groupe qui mènent à la même page sont
   réunies en une ligne avec leur nombre (`collapseSameLink`, @menao/core). Le conseiller garde
   son formulaire d'actualités à part (il n'a pas d'e-mails de suivi).
8. **Application MENAO** : retirée du menu tant qu'aucun lien de magasin n'est configuré
   (même règle que la fenêtre de téléchargement de l'accueil).
9. **PV de réception** : les quatre cases restent ; `TODO(legal)` pour savoir lesquelles sont
   exigées et si elles peuvent être regroupées (question pour l'avocat).
10. **Voile** : `bg-voile-pro` (F-250) posé sur toute la colonne de l'espace particulier, sous
    la barre du haut ; les pages du particulier n'ont plus de fond crème plein qui le cacherait.

## Conséquences

- Aucune migration. Site, plus l'ordre de « À faire » partagé avec l'appli (`@menao/core`).
- Tests : ordre de `clientTodos`, titre du prochain passage, regroupement des notifications ;
  parcours de bout en bout mis à jour (échéancier daté, formulaire d'e-mails unique).
- Couleurs des lignes « À faire » dans `CLIENT_TODO_TONES` (`@menao/ui-tokens`).
