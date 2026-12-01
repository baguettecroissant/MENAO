# ADR 0415 — Fiches à identifiant de l'espace pro sans serveur (lot B)

- Statut : accepté le 30/11/2026 (« go pour le lot B »). Suite des ADR 0413 et 0414, dont le menu
  a été mesuré en production : 4 à 54 ms au clic, première ouverture comprise, sans requête de
  page.
- Fonctionnalité : F-216.

## Décision

1. **Le registre des écrans accepte `[id]`** dans une adresse (identifiant au format UUID) ; l'écran
   reçoit les paramètres lus dans l'adresse. Sept adresses de plus :
   - fiche d'un chantier (`/pro/chantiers/[id]`) et son éditeur de devis (`…/devis`) ;
   - fiche d'une demande (`/pro/demandes/[id]`) ;
   - conversation (`/pro/messages/[id]`) ;
   - fiche d'une dépense (`/pro/depenses/[id]`) ;
   - ouvrage de la Bibliothèque (`/pro/bibliotheque/[id]` et `/nouveau`).
2. **Les fiches dont le lien est à l'écran sont lues d'avance**, en un seul aller-retour
   (`refreshFiches`, 12 au plus), une fois l'écran affiché puis 3 s plus tard (liste arrivée
   entre-temps). L'éditeur de devis en fait partie (lien « Préparer » de l'accueil). Une fiche lue
   il y a moins de 30 s n'est pas relue. Une fiche dont le lien n'est
   pas visible s'ouvre sur le squelette, le temps de la lire.
3. **Lectures du serveur, mêmes droits que les pages** (`fiche-views.ts`) : la place dans l'équipe
   est vérifiée pour les demandes et les dépenses, la base filtre le reste (RLS).
4. **Une demande devenue chantier** apporte aussi la fiche de ce chantier ; l'écran remplace
   l'adresse par celle du chantier, comme le faisait la redirection de la page.
5. **L'ouvrage vient de la Bibliothèque déjà en cache** : aucune lecture de plus. Après la
   création d'un ouvrage (`?enregistre=1`), l'écran attend la Bibliothèque relue.
6. **Une adresse, un écran** : passer d'une fiche à une autre recrée l'écran, rien de saisi ne
   passe de l'une à l'autre.
7. **Au premier chargement d'une page**, la promesse envoyée par le serveur sert de lecture en
   cours : l'écran l'attend au lieu de relancer la même lecture (`Seed`).
8. **Conversation** : un nouveau message ou une pièce jointe relit seulement la conversation, plus
   toute la page du serveur.

## Conséquences

- `ChantierApp`, `QuoteEditorApp`, `ProMessagesApp`, `refreshChantierView` et `useSeededQuery`
  disparaissent : les pages ne font plus que vérifier l'accès et envoyer leurs données au cache.
- Une fiche introuvable s'affiche comme « page introuvable » par le navigateur ; la page du serveur
  répond 200 et non plus 404 (espace connecté, non indexé).
- Restent servis par le serveur : aperçu et envoi du devis, signalement, modification d'une
  dépense, appels d'offres, et le reste de l'espace (équipe, aide, notifications) : lot C.
- Les URL signées (photos, pièces) d'une fiche en cache sont relues à l'ouverture si la fiche a
  plus de 30 s.
