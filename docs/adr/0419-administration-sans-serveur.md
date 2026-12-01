# ADR 0419 — Administration sans serveur

- Statut : accepté le 01/12/2026 (« go pour l'administration »). Suite des ADR 0413 à 0418 :
  les espaces pro, client et commercial affichent déjà leurs écrans dans le navigateur.
- Fonctionnalité : F-220.

## Décision

1. **Même aiguillage que les autres espaces** (`components/app/screen-switch.tsx`), monté dans la
   coque de l'administration avec le rôle du membre : seuls les écrans ouverts à son rôle sont
   affichés par le navigateur ; les autres adresses gardent la page du serveur et sa garde.
2. **47 pages sur 51 affichées par le navigateur**, en cinq groupes, chacun avec ses descriptions
   de vues (`lib/admin/views/specs-<groupe>.ts`, connues du navigateur), ses lectures
   (`lib/admin/views/<groupe>.ts`, serveur), son registre (`components/admin/app/registry-<groupe>.ts`)
   et ses écrans (`components/admin/app/screens/`) :
   - suivi : accueil, recherche, tickets, demandes, chantiers, personnes et leurs fiches ;
   - artisans : dossiers, inscriptions en cours, fiche, conformité, échéances, contrôles ;
   - argent : paiements, abonnements, recharges, parrainages, partenaires et fiche, objectifs,
     marché ;
   - équipe : commerciaux, fiche, carte, pilotage, candidats, fiche, test, réunions ;
   - pilotage : lancement (planning, membre, tâches, chiffres, codes, rythme), réglages, équipe,
     listes de référence, IA, notifications, activité, journal.
3. **Accès de chaque vue** (`lib/admin/views/access.ts`) : `team`, `staff`, `verifier` ou `admin`,
   comme la garde de sa page. La lecture `POST /admin/vues` exige un membre de l'équipe avec la
   double authentification (sinon 401 et page rechargée) et ne lit que les vues ouvertes à son
   rôle ; la base applique toujours ses propres règles.
4. **Filtres, recherche et pages dans la clé du cache** : chaque vue déclare les paramètres
   d'adresse qui changent ses données (`search`), pris sous une forme unique (`pickSearch`) par la
   page du serveur et par l'écran : `["admin", vue, id, paramètres]`. Les paramètres d'affichage
   seul (`fait`, `erreur`, onglet, pôle…) sont lus par l'écran. En changeant de filtre, la liste
   précédente reste affichée, estompée, le temps de lire la nouvelle.
5. **Formulaires de recherche** : l'aiguillage commun change aussi l'adresse sur place pour un
   formulaire GET vers un écran (écouté après React : un formulaire qui traite lui-même son envoi
   est laissé tel quel).
6. **Lectures d'avance** : rubriques du menu à l'ouverture, par paquets de 16 vues ; fiches et pages
   secondaires quand leur lien est à l'écran. La fiche d'un artisan (une vingtaine de lectures et
   des liens signés) n'est jamais lue d'avance (`ahead: false`) : elle l'est à l'ouverture.
7. **Restent des pages du serveur** : double authentification (activer, vérifier), relevé d'un
   conseiller (document imprimable hors de la coque) et conversation d'un ticket, dont chaque
   ouverture est inscrite au journal (ADR 0277) : une lecture d'avance l'aurait ouverte sans clic.

## Conséquences

- Les vues n'envoient que ce que les écrans affichent : montants retirés pour le support (ADR
  0286), IBAN des relevés réduit à « renseigné ou non », candidat lu colonne par colonne, données
  du journal mises en forme sur le serveur.
- Quelques constantes partagées sortent des modules réservés au serveur (`page-size.ts`,
  `artisan-file-statuses.ts`, `settings-sections.ts`), réexportées par leurs anciens modules.
- La liste des candidats efface toujours les CV des candidatures supprimées en la lisant : cela
  arrive aussi lors d'une lecture d'avance (sans effet visible).
- Les pastilles du menu (dossiers, tickets à traiter) sont recalculées à chaque page du serveur
  (après un enregistrement), pas à chaque écran.
- Prochaine étape : lectures de l'espace pro hors des actions serveur (ADR 0417).
