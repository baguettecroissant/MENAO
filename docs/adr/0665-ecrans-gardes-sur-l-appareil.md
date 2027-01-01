# ADR 0665 — Écrans du menu gardés sur l'appareil, lectures d'avance par priorité (F-506)

Date : 1er janvier 2027. Statut : accepté.

## Contexte

Depuis les ADR 0405 et 0413 à 0418, passer d'un onglet à l'autre ne demande plus la page au serveur :
l'écran s'affiche en quelques millisecondes, à condition que ses données soient déjà dans le cache du
navigateur. Ce cache était vide à chaque ouverture du site. Un clic dans les premières secondes tombait
donc sur l'écran de chargement, dans les trois espaces.

Mesures (compte fictif, base de test) et lecture du réseau :

- une vingtaine de lectures d'avance partaient en même temps et se ralentissaient entre elles ;
- dans l'espace pro, les vues du menu étaient lues par des **actions serveur**, que Next exécute l'une
  après l'autre. La requête de 6,5 s vers `/pro/tableau-de-bord`, vue juste après l'affichage, n'était
  pas une seconde lecture de la page : c'était cette action (huit vues d'un coup), et tout clic pendant
  ce temps attendait derrière elle.

## Décision

1. **Mémoire sur l'appareil.** Les dernières lectures des écrans du menu sont rangées dans
   `localStorage` et remises dans le cache à l'ouverture, avec leur vraie date et marquées à relire :
   l'écran s'affiche aussitôt, la lecture se fait derrière. Règles dans `packages/core/saved-reads` :
   liste autorisée de clés, 300 000 caractères par lecture et 2 millions en tout, quatre jours au plus,
   rien d'une autre version du site ni d'un autre compte. Toute erreur de stockage est ignorée.
2. **Jamais gardés** : administration, démonstrations, éditeurs et aperçus de devis, fiches,
   signalements, courriers, carnet de clients, notes, logement, tournée et pièces du conseiller. Les IBAN,
   adresses, adresses e-mail et positions sont retirés des lectures gardées ; tant que l'adresse n'est pas
   relue, aucun itinéraire n'est proposé. Les noms et les numéros de la
   rubrique Appels restent : sans eux, l'écran n'aurait plus de sens.
3. **Effacement** à la déconnexion (un seul composant, `SignOutForm`, pour tous les formulaires), sur la
   page de connexion et dès qu'un autre compte ouvre un espace.
4. **Données du serveur** : quand l'écran vient de la mémoire, la promesse envoyée avec la page (`Seed`)
   sert de relecture, sans seconde lecture.
5. **Témoin** : « Mise à jour… » seulement si la relecture dure plus de 1,2 s ; date des données et
   « Réessayer » si elle échoue. Une photo dont le lien signé a expiré est remplacée par une image vide
   jusqu'à la relecture.
6. **Lectures d'avance** : trois écrans à la fois (six chez le particulier, dont les vues sont petites), ceux dont le lien est visible d'abord ; lecture
   immédiate d'un lien survolé, touché ou atteint au clavier.
7. **Espace pro** : les vues du menu passent par `POST /pro/vues`, comme `/mon-espace/vues` et
   `/commercial/vues`. Mêmes droits vérifiés côté serveur, réponse `private, no-store`.
8. **« Outils » du commercial** devient un écran du navigateur, comme le reste du menu. « Terrain » (la
   liste des prospects) reste une page du serveur : recherche, filtres et pages sont faits par la base
   (ADR 0418).

## Conséquences

- Après une vraie connexion, la mémoire est vide (elle vient d'être effacée) : là, ce sont les points 6
  et 7 qui servent. Elle aide à chaque réouverture du site avec une session encore ouverte.
- Chaque mise en ligne repart d'une mémoire vide, pour ne jamais relire une ancienne forme de données.
- Sur un ordinateur partagé, des données du compte restent lisibles dans le navigateur tant que la
  personne ne s'est pas déconnectée, comme sa session elle-même.
- Un nouvel écran n'est gardé que s'il est ajouté à la liste de `saved-reads`.
