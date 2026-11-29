# ADR 0406 — Accueil et Demandes en mode appli (lot R2)

- Statut : accepté. Suite de l'ADR 0405 (« MENAO comme Nailsy », 29/11/2026).
- Fonctionnalité : F-207.

## Constat

- Après l'ADR 0404, une page déjà vue revient tout de suite pendant 30 s seulement ; ensuite, au
  clic, l'écran de chargement s'affiche le temps que le serveur relise tout (l'accueil fait une
  dizaine de lectures : paiements, devis, grade, avis, formule…).

## Décision

1. **La page n'attend plus ses données.** Le serveur vérifie le compte (un appel depuis
   l'ADR 0405), puis envoie la page avec une promesse de données qui arrive dans la foulée.
2. **Lecture « déjà en cache, puis fraîche »** (`useSeededQuery`) :
   - page déjà visitée : affichage immédiat depuis le cache, même après 30 s, puis les données
     fraîches du serveur remplacent l'affichage dès qu'elles arrivent ;
   - première visite : écran de chargement de la rubrique, comme avant.
3. **Mêmes lectures au serveur et dans le navigateur** (`requests-data.ts`, `dashboard-data.ts`,
   avec le client Supabase de chacun) ; la mise en forme de l'accueil (`dashboardModel`) est
   commune. Demandes et chantiers sont partagés avec l'agenda (`proActivityKey`).
4. **En direct** (`useLiveRefresh`, commun avec l'agenda) : une nouvelle demande, une étape de
   chantier ou une visite relit l'espace pro en cache. Tables déjà diffusées (`requests`,
   `chantier_events`, `appointments`) : aucune migration.

## Conséquences

- Les tests de bout en bout existants (connexion → accueil, demandes) couvrent le premier
  affichage ; le comportement visible ne change pas, il est seulement plus rapide.
- Les pages d'exemple et la vue ouvrier de l'accueil restent préparées par le serveur.
- Suite : R3 chantiers et messages, R4 argent, sur le même modèle.
