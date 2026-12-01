# ADR 0418 — Espace commercial sans serveur

- Statut : accepté le 01/12/2026 (« go pour l'espace commercial »). Suite des ADR 0413 à 0417 :
  l'espace pro et l'espace client affichent déjà leurs écrans dans le navigateur.
- Fonctionnalité : F-219.

## Décision

1. **Même aiguillage que les espaces pro et client** (`components/app/screen-switch.tsx`), monté
   dans la coque de l'espace commercial, démo comprise (l'aiguillage est sous la garde de la démo,
   qui arrête toujours les actions).
2. **24 adresses sur 25 affichées par le navigateur**, en quatre groupes, chacun avec ses vues
   (`lib/commercial/views/<groupe>.ts`), son registre (`components/commercial/app/registry-<groupe>.ts`)
   et ses écrans (`components/commercial/app/screens/`) :
   - terrain : accueil, inscriptions, inscrire, contacts chauds et fiche, fiche prospect ;
   - résultats : mes gains, à venir, relevé, facturation, défi, semaine ;
   - journée : ma journée, tournée et bilan, planning, annonces, objection, notifications ;
   - démarrer : bien démarrer, module de formation, guide, rubrique du guide, entraînement.
3. **Lectures par une requête, pas par une action serveur** : `POST /commercial/vues`
   (`fetchCommercialViews`), comme l'espace client depuis l'ADR 0417. Même accès que les pages
   (`getCommercialSpace` : compte commercial ou démo ouverte par son lien). Les écrans du menu
   sont lus à l'ouverture de l'espace, les fiches et les pages moins fréquentes quand leur lien
   est à l'écran.
4. **Noms courts dans les adresses** : `matchPath` reconnaît `[slug]` (minuscules, chiffres,
   tirets) pour les rubriques du guide et les modules de formation ; une adresse fixe passe avant
   (`guide/entrainement`).
5. **Rien de sensible de plus dans le navigateur** : les bonnes réponses des quiz restent sur le
   serveur (la vue n'envoie que les questions) ; la liste des contacts chauds n'envoie ni prénom
   ni téléphone, réservés à la fiche d'un contact pris par le commercial.
6. **Reste une page du serveur** : la liste des prospects. Sa recherche, ses filtres, sa
   pagination et sa carte interrogent toute la base de prospects ; ses liens ouvrent les fiches
   dans le navigateur.

## Corrections du socle commun

- **Repère dans la page** (`?vue=tout#semaine-…` du planning) : après le changement d'adresse,
  l'aiguillage fait défiler jusqu'au repère (vaut aussi pour les espaces pro et client).
- **`Seed` et `family`** : une page jamais ouverte, atteinte par le serveur après un
  enregistrement (fin de tournée → bilan), marque aussi les autres écrans à relire.

## Conséquences

- Les titres d'onglet d'un module de formation et d'une rubrique du guide sont génériques
  (« Ma formation », « Guide terrain ») quand l'écran est affiché par le navigateur.
- La célébration d'une prime (coque de l'espace) n'est vérifiée qu'à un chargement par le serveur
  (« Mes inscriptions » relit sa page toutes les 30 s, comme avant).
- Les liens signés (pièces, factures) restent valables 10 minutes : une vue gardée plus longtemps
  en cache peut en montrer un expiré jusqu'à sa relecture, comme dans l'espace client.
- L'espace pro lit encore ses vues par des actions serveur (ADR 0417) ; prochaine étape :
  l'administration.
