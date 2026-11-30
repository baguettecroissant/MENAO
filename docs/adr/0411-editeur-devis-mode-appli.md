# ADR 0411 — Éditeur de devis en mode appli

- Statut : accepté le 30/11/2026 (« go pour l'éditeur de devis »). Suite des ADR 0405 à 0410.
- Fonctionnalité : F-212.

## Constat

- L'éditeur (/pro/chantiers/[id]/devis) attend une dizaine de lectures avant de s'afficher :
  détail du chantier, brouillon et lignes, entreprise, dictée, formule, appel avec Manon, appels
  d'offres, coûts de la bibliothèque, seuil de marge.
- C'est un écran de saisie : des données plus récentes ne doivent jamais effacer ce que
  l'artisan est en train d'écrire.

## Décision

1. **Une seule « vue » de l'éditeur** (`quote-editor-view.ts`, serveur), qui reprend à
   l'identique les lectures de la page. La page vérifie le droit « argent », puis envoie la
   promesse de la vue sans l'attendre.
2. **Préchargement depuis la fiche du chantier** : quand un devis est attendu (rendez-vous
   planifié ou devis à revoir, droit « argent »), la fiche lit l'éditeur d'avance par l'action
   serveur `refreshQuoteEditorView` (mêmes droits que la page). Le bouton « Créer le devis »
   ouvre alors l'éditeur sans attente.
3. **Rien de saisi n'est effacé.** Quand des données fraîches arrivent, l'éditeur ne repart de
   leurs lignes que si :
   - elles diffèrent de ce qu'il affiche (comparaison par `editorContent`) ;
   - aucune modification n'est en cours.

   Sinon, il garde son état, et l'enregistrement de l'artisan fait foi, comme avant.

4. **Pas de relecture au retour sur l'onglet**, ni de mise à jour en direct pour cet écran.
5. Après un enregistrement, la fiche du chantier et les listes de l'Argent sont relues à la
   prochaine visite (invalidation du cache). L'éditeur lui-même est rafraîchi par la page
   (`revalidatePath`, inchangé).

## Conséquences

- L'éditeur (`QuoteEditor`) reçoit deux rappels facultatifs, `onStateChange` et `onSaved`.
  Les pages d'exemple et d'aperçu qui l'utilisent sont inchangées.
- Chaque ouverture de fiche qui attend un devis coûte un appel en plus au Worker, ce qui reste
  négligeable.
- L'aperçu et l'envoi restent préparés par le serveur : ils montrent le document enregistré, qui
  ne doit jamais venir d'un cache.
