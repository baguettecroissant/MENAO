# ADR 0417 — Espace client sans serveur

- Statut : accepté le 01/12/2026 (« go pour l'espace client »). Suite des ADR 0413 à 0416, dont
  l'espace pro a été mesuré en production : 10 à 90 ms au clic, sans requête de page.
- Fonctionnalité : F-218.

## Décision

1. **Un aiguillage commun** (`components/app/screen-switch.tsx`) : interception des clics,
   titre de l'onglet, écran affiché depuis le cache, lecture d'avance à l'ouverture et des liens
   visibles. Chaque espace lui donne son registre et sa façon de lire ; l'espace pro garde ses
   droits par place dans l'équipe et ses lectures (inchangées).
2. **Dix adresses de l'espace client affichées par le navigateur** : accueil « Mes chantiers »,
   messages et conversation, documents, nouvelle demande, inviter un artisan, fiche d'un chantier,
   devis reçu, avis, signalement.
3. **Lectures** : une seule requête (`POST /mon-espace/vues`, `fetchClientViews`) lit plusieurs
   vues en un aller-retour, avec les mêmes requêtes que les pages (la base ne renvoie au
   particulier que ses données). Accueil, messages et documents sont lus à l'ouverture de
   l'espace ; le reste quand son lien est à l'écran. Ce n'est pas une action serveur : Next range
   les actions dans une seule file et les envoie à l'adresse courante. Après la signature d'un
   devis ou d'un PV (action qui redirige vers le prestataire), une lecture restée dans la file
   partait vers le prestataire et était bloquée par la politique de sécurité (CSP) ; elle
   retardait aussi les clics du particulier.
4. **Après un enregistrement** (devis refusé, avis, créneau accepté…), la page relue par le
   serveur renvoie sa vue ; les autres écrans du client sont marqués à relire (`Seed`, option
   `family`) et le sont à leur prochaine ouverture ou dès que leur lien est visible.
5. **Restent des pages du serveur** : acompte, signature du devis, paiement au démarrage, solde
   et réception (PV signé) — elles passent par Stripe ou la signature électronique.
6. **Particuliers seulement** : l'aiguillage n'est monté que pour un compte particulier ; les
   pages de l'espace client renvoient les autres rôles vers leur espace (l'accueil le faisait
   déjà, les fiches répondaient « introuvable »).

## Conséquences

- Les pages de ces adresses ne font plus que vérifier le compte et envoyer leur vue au cache.
- Une fiche introuvable s'affiche comme « page introuvable » par le navigateur ; la page du
  serveur répond 200 (espace connecté, non indexé).
- L'espace pro lit encore ses vues par des actions serveur (ADR 0413 à 0416) : même risque après
  une redirection vers Stripe, à passer au même mode de lecture.
- Prochaines étapes : espace commercial, puis administration.
