# ADR 0409 — Rubrique Argent en mode appli (lot R4)

- Statut : accepté le 30/11/2026 (« go pour R4 »). Dernier lot du plan R1-R4 (ADR 0405, 0406,
  0408).
- Fonctionnalité : F-210.

## Décision

1. **Devis, Factures, Dépenses** : la page n'attend plus sa liste.
   - Le serveur vérifie le compte et les droits (patron, chef d'équipe), puis envoie la promesse.
   - Une liste déjà vue s'affiche aussitôt depuis le cache, puis prend les données fraîches.
   - Lectures communes au serveur et au navigateur : `money-data.ts`. `loadExpenses` en dépend
     pour l'export comptable.
2. **En direct** : une étape de chantier (signature, acompte, réception) relit devis et factures.
   `chantier_events` est déjà diffusée : aucune migration.
3. **Inchangés** :
   - Suivi (compta avancée), qui redirige côté serveur si l'option n'est pas incluse ;
   - Paiements (un formulaire de réglages) ;
   - Bibliothèque d'ouvrages.

## Conséquences

- Le plan « MENAO comme Nailsy » (R1 à R4) est terminé pour les listes de l'espace pro. Suites
  possibles : fiche chantier, éditeur de devis, bibliothèque.
