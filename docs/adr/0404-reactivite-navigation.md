# ADR 0404 — Réactivité de la navigation

- Statut : accepté. Retour du 29/11/2026 : « MENAO est lent, pas réactif du tout quand on appuie sur
  un bouton […] je compare à nailsy.fr, c'est le jour et la nuit ».
- Fonctionnalité : F-205.

## Constat

- Nailsy est une application qui tourne dans le navigateur (Vite + React) : changer de page ne
  demande rien au serveur, les données restent en mémoire.
- MENAO (Next.js) prépare chaque page sur le serveur. Dans les espaces connectés, il n'y avait
  **aucun écran de chargement** : au clic, rien ne bougeait tant que la page n'était pas prête, ce qui
  donnait l'impression d'un bouton mort.
- Chaque page attendait aussi les **compteurs du menu**, calculés en relisant toutes les demandes et
  tous les chantiers, et la vérification de la charte se faisait **à part**, avant le reste.
- Pas en cause : la distance (Vercel à Paris, base à Londres, ~10 ms) et les sessions (clés ES256,
  vérifiées sans appel réseau).

## Décision

1. **Écran de chargement** (`loading.tsx`) dans l'espace pro, ses sous-espaces (argent, vitrine),
   l'espace client, le compte et le back-office : il s'affiche **dès le clic**, menu en place, et il
   est préchargé avec les liens visibles. L'espace des conseillers l'avait déjà (ADR 0396).
2. **Cache de navigation** (`experimental.staleTimes`) : une page déjà vue revient aussitôt pendant
   30 s (5 min pour les pages fixes). Un enregistrement la rafraîchit (`revalidatePath`).
3. **Compteurs du menu envoyés après la page** : la mise en page de l'espace pro ne les attend plus,
   les pastilles arrivent un instant plus tard (`proShellFrame` / `proShellBadges`).
4. **Charte lue en même temps** que le profil, l'abonnement, les documents et les absences : un
   aller-retour de moins à chaque page.

## Conséquences

- Une page tout juste revisitée peut avoir jusqu'à 30 s de retard sur un changement fait ailleurs
  (autre appareil, autre membre de l'équipe) ; un rechargement ou un enregistrement la remet à jour.
- Pistes suivantes si besoin : regrouper la lecture du compte en une seule fonction en base, et
  alléger les compteurs (une fonction dédiée au lieu de relire demandes et chantiers).
