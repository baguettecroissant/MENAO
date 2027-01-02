# ADR 0675 — Espace terrain de la direction : une adresse, deux espaces (F-516)

Date : 2 janvier 2027. Statut : accepté. Complète les ADR 0205, 0640, 0645 et 0673.

## Contexte

Un membre de la direction va aussi voir des artisans. Un compte n'a qu'un rôle : il lui fallait une
seconde adresse pour être compté comme les conseillers. Il doit garder la sienne.

## Décision

1. **Le rôle ne change pas.** La direction reste `admin`, avec tous ses droits. Ce qui ouvre l'espace
   terrain, c'est une fiche dans `commercials` : `app.my_commercial_id()` accepte aussi la direction, avec
   la double authentification. Toutes les fonctions et règles de l'espace passent par elle.
2. **Seule la direction l'ouvre**, pour un membre de la direction, depuis Commerciaux
   (`admin_open_field_space`). Statut « salarié » : ni primes, ni relevés, ni factures.
3. **Ses données seulement.** Les règles de lecture laissent la direction voir les lignes de tous les
   conseillers : dans l'espace terrain, toute lecture directe d'une table est filtrée sur sa fiche.
4. **Un bouton dans chaque sens**, dans le menu. Le compte et les notifications s'affichent dans l'espace
   d'où l'on vient (cookie `menao_espace`). « Mon espace terrain » referme une démo restée ouverte.
5. **« Mon compte » en partie** : nom, téléphone et photo (ils vont sur sa carte) et appareils connectés.
   Adresse, mot de passe, export et suppression restent fermés : ils touchent à l'administration.
6. **Sur sa carte, son titre est « Direction »** (carte, page du QR code, contact enregistré).
7. **Le responsable d'équipe ne suit pas la direction** (`app.lead_team_ids`).

## Conséquences

- Suspendre la fiche ferme l'espace terrain, pas l'administration ; perdre le rôle ferme les deux.
- Une nouvelle lecture directe (`from("commercial_…")`) dans l'espace terrain doit être filtrée sur la fiche.
- Test 319.
