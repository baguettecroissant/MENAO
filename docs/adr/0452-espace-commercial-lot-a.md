# ADR 0452 — Espace commercial, lot A : l'argent qui attend, le terrain et les bons outils

- Statut : accepté le 08/12/2026 (« ok pour tout, lance les deux »).
- Fonctionnalité : F-255. Suit l'ADR 0451 (check-up de l'espace commercial).

## Contexte

Revue de tous les écrans avec un compte de conseiller de test : des erreurs (cloche des
particuliers, contacts chauds hors secteur, relance en retard non signalée, anciens libellés), et
des outils manquants (argent en attente invisible, liste Terrain sans métier ni distance, fiche
prospect sans « inscrire », lien et QR sur une autre page).

## Décision

1. **Notifications** : la page commune reconnaît le conseiller ; sous-titre à lui, et à la place
   des préférences d'e-mails de chantier, un renvoi vers ses alertes sur le téléphone.
2. **Argent qui attend** (`commercialMoneyTodo`, cœur) : un relevé sans facture n'est pas viré.
   En tête de l'accueil : « 110 € de primes vous attendent », avec le RIB ou la facturation à
   compléter d'abord, sinon la facture du plus ancien relevé. « Bien démarrer x sur 14 » tant que
   le badge n'est pas obtenu.
3. **Contacts chauds** : le nombre annoncé (accueil, Terrain) ne compte que ceux du secteur et
   ceux pris en main ; la liste garde les autres.
4. **Relances en retard** dites « en retard » (accueil, coach, liste Terrain).
5. **Terrain** : filtre par métier (codes APE de la tournée) et tri « près de moi » ; la position,
   arrondie, passe par un cookie d'une heure, jamais par l'adresse, et n'est pas enregistrée
   (migration `commercial_prospects` : `p_ape`, `p_lat`, `p_lng`).
6. **Fiche prospect** : « Inscrire cet artisan » (SIRET repris), Appeler et SMS en haut ; titre
   « Fiche prospect », retour « Terrain ». Le téléphone se saisit « 06 12 34 56 78 ».
7. **Inscrire un artisan** : le lien (WhatsApp, SMS, copier) et le QR code s'ouvrent dans une
   feuille ; l'ancienne page `/commercial` ne sert plus qu'à l'accueil de la démo.
8. **Libellés** : « kbis » garde sa majuscule, « Son entreprise n'apparaît pas », « Terrain ›
   Tournée », « Inscrire un artisan » dans Gains, « Aucune prime en cours de vérification ».

## Conséquences

- Une migration (fonction des prospects, tests pgTAP mis à jour).
- Site seulement : déploiement Cloudflare sur accord, migration sur staging après la fusion.
- Constaté sur staging : la prime de 110 € de Lucas vient d'un artisan supprimé depuis (données
  d'essai) ; garder ou non une prime dont l'artisan supprime son compte reste à décider.
