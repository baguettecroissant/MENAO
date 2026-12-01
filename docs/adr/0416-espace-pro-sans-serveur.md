# ADR 0416 — Reste de l'espace pro sans serveur (lot C)

- Statut : accepté le 01/12/2026 (« go pour le lot C »). Suite des ADR 0413, 0414 et 0415, dont
  les fiches ont été mesurées en production : 11 à 43 ms au clic, sans requête de page.
- Fonctionnalité : F-217.

## Décision

1. **Douze adresses de plus sont affichées par le navigateur** :
   - « Mon équipe », « Aide et support », « Envoi au comptable », « Mes disponibilités » et la
     liste des appels d'offres ;
   - les outils de la Bibliothèque (augmenter ses prix, importer son catalogue, prix des
     factures) ;
   - nouvelle dépense et modification d'une dépense ;
   - aperçu et envoi du devis, signalement d'un problème sur un chantier.
2. **Lues quand leur lien est à l'écran** : ces écrans sont moins visités que le menu. Leur vue
   n'est pas lue à l'ouverture de l'espace mais avec les fiches dont le lien est visible, dans le
   même aller-retour (`refreshOnSight`) : les actions du serveur passent l'une après l'autre.
   Exception : « Envoi au comptable », dont le lien est rangé dans le menu « … » de Factures et
   Dépenses (jamais visible), est lu à l'ouverture de l'espace avec le menu (1,6 s mesurée sinon).
3. **Pas de lecture en plus quand les données sont déjà en cache** : les outils de la Bibliothèque
   prennent la Bibliothèque (qui porte maintenant les droits de la formule et le détail des prix
   repérés dans les factures) ; les chantiers proposés dans une dépense viennent de la liste des
   chantiers.
4. **Aperçu et envoi du devis sont des fiches** (`devis-apercu`, `devis-envoi`), lues d'avance
   depuis les onglets de l'éditeur. Chaque enregistrement du brouillon les efface ; quitter l'envoi
   aussi (et marque le chantier et l'argent à relire). Un renvoi vers un autre écran (chantier
   avancé, brouillon vide) lu avant l'ouverture est relu avant d'être suivi. L'éditeur lit l'aperçu
   d'avance dès qu'un brouillon est enregistré, et « Générer le devis » l'ouvre sans page du
   serveur (0,85 s mesurée sinon).
5. **Mêmes droits que les pages** : chaque vue passe par `requireProSpace` ou
   `requireTeamPermission`, la base filtre le reste (RLS). « Mon équipe » reste au patron.

## Conséquences

- Les pages ne font plus que vérifier l'accès et envoyer leurs données au cache (`Seed`).
- Restent servis par le serveur : la fiche d'un appel d'offres et « Demander à MENAO » (outils sur
  ordinateur, formulaires du serveur), ainsi que l'inscription et le dossier (`/pro/onboarding`).
- Prochaine étape : espaces client, commercial et administration.
