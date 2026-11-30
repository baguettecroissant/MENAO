# ADR 0414 — Tout le menu de l'espace pro sans serveur (lot A)

- Statut : accepté le 30/11/2026 (« go pour le lot A »). Suite de l'ADR 0413, dont l'essai a été
  mesuré en production : 7 à 20 ms au clic, première ouverture comprise, sans requête de page.
- Fonctionnalité : F-215.

## Décision

1. **Neuf écrans de plus dans le registre** (ADR 0413) : Accueil, Demandes, Chantiers, Agenda,
   Messages, Secrétaire, Ma fiche, Avis et Mon grade. Avec Mon profil et la rubrique Argent, toutes
   les entrées du menu de l'espace pro s'affichent dans le navigateur.
2. **Deux sortes de lecture**, selon ce qui existe :
   - dans Supabase, depuis le navigateur : accueil, demandes, chantiers, messages (lectures
     partagées des ADR 0405 à 0409) ;
   - par une action serveur qui rend la « vue » de l'écran : cadre de l'agenda, secrétaire, fiche
     publique, avis, grade (`lib/artisan/menu-views.ts`).
3. **Les vues du serveur sont lues d'avance en un seul aller-retour** (`refreshMenuViews`). Les
   actions serveur de Next passent l'une après l'autre : sept lectures séparées auraient fait
   attendre un enregistrement lancé juste après l'ouverture de l'espace.
4. **Le compte est connu des écrans** (`ProSpaceProvider`, alimenté par `proSpaceInfo` dans la
   coque) : place dans l'équipe, prénom, entreprise, état du dossier, date du jour.
5. **Agenda** : l'écran reçoit son cadre (horaires, chantiers, équipe) du cache et lit lui-même
   les éléments de chaque période, comme avant. Ce que le serveur lit pour l'adresse demandée
   est rangé dans le cache par `AgendaSeed`.
6. **Paramètres d'adresse lus par l'écran** : `?vue=` de la secrétaire, `?filtre=` des avis,
   `?annee=` de l'accueil. Ces changements se font sur place, sans relire les données.
7. Les onglets de « Ma vitrine » sont affichés par les écrans, comme ceux d'Argent.

## Conséquences

- Les conversations ouvertes (`/pro/messages/[id]`), les fiches et les formulaires gardent leur
  page préparée par le serveur : ce sera le lot B (adresses à paramètre).
- La page hors formule de la secrétaire devient un composant (`SecretaryNotIncluded`).
- Au premier chargement d'une adresse du registre, le contenu arrive après le démarrage du code
  du navigateur (squelette d'abord), comme pour l'essai.
