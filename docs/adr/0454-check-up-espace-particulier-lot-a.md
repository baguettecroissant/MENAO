# ADR 0454 — Check-up de l'espace particulier, lot A

- Statut : accepté le 08/12/2026 (« GO » pour le lot A et la maquette du lot B).
- Fonctionnalité : F-257. Le lot B (rangement, maquette du lot 107) suivra.

## Contexte

Revue de tous les écrans de l'espace particulier sur menao.fr, avec le compte de démonstration
de l'utilisateur, sur ordinateur et sur téléphone : 22 points, dont 12 erreurs à corriger tout de
suite (ce lot) et 10 points de rangement à valider sur maquette (lot B).

## Décision

1. **Mention de TVA du devis** : un devis qui compte de la TVA ne porte jamais « TVA non
   applicable, art. 293 B du CGI », même si l'artisan est passé en franchise après l'envoi (le
   document relisait le régime actuel de l'entreprise). La franchise s'affiche seulement si
   l'entreprise est en franchise **et** que le devis ne compte aucune TVA.
2. **Réserves depuis la page de réception** : « Réceptionner » (accueil) ouvre le PV ; la page
   propose désormais « Ajouter des réserves », et « Finalement, pas de réserves » pour revenir.
3. **« À faire maintenant »** compte le paiement au démarrage des travaux (oublié par l'accueil
   web, déjà présent dans l'appli et sur la fiche du chantier).
4. **Prochain passage** : « Aujourd'hui · 14h00 », « Demain · … » ; la valeur passe à la ligne
   au lieu d'être coupée.
5. **Messages** : « Rechercher un artisan, un chantier… » côté particulier.
6. **Dates** : « 1er janvier » (Intl écrit « 1 janvier ») dans tous les formats en toutes
   lettres ; plus de « 05/12/2026 » dans l'espace particulier (pastilles, documents, fiche).
7. **Temps écoulé** compté au calendrier de Paris (« hier », « il y a 2 jours »), comme les
   groupes « Hier » / « Cette semaine » des notifications.
8. **Pastille de l'accueil** = nombre de « À faire maintenant » (elle ne comptait que les devis
   et paiements).
9. **Métier** écrit comme sur les cartes (« Électricité ») sur la fiche du chantier.
10. **Pas de nom répété** dans « À faire » (« Nathalie a terminé les travaux · Nathalie »).
11. **Devis** : « Demander une modification » et « Refuser » l'un sous l'autre dans le panneau.

## Conséquences

- Aucune migration ; site seulement (Cloudflare sur accord). L'appli native n'est pas touchée.
- Test du modèle de devis ajouté (régime changé après l'envoi).
- Les données de démonstration du compte de l'utilisateur gardent un devis à 5,5 % chez un artisan
  en franchise : il s'affiche désormais avec sa TVA, sans la mention 293 B.
