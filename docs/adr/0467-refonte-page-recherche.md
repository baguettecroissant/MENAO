# ADR 0467 — Refonte de la page recherche (F-271)

Date : 10/12/2026 · Statut : accepté

## Contexte

La maquette « Refonte de la page recherche » (ordinateur et téléphone) a été validée pour la
saisie du besoin (`/recherche`) et la vérification des critères (`/recherche/[id]`). Jusqu'ici,
`/recherche` affichait la page d'attente du lancement (`RequestsSoon`) tant que les demandes de
devis étaient fermées (ADR 0387) : le public ne pouvait pas essayer la recherche.

## Décisions

1. **Saisie ouverte avant le lancement.** `/recherche` affiche toujours le formulaire. L'analyse
   (`analyze-need`, création du projet) n'a jamais été fermée côté serveur ; rien n'est à rouvrir.
   `requestStepOpen` (`packages/core/src/launch.ts`) dit quelles étapes du parcours sont ouvertes :
   saisie et critères toujours, choix des artisans et envoi seulement avec les demandes.
2. **Envoi bloqué à la vérification des critères.** Demandes fermées : le bouton « Trouver
   l'artisan idéal » ouvre le message du lancement (`fr.launch`, bouton « Vous êtes artisan ?
   Rejoindre MENAO ») au lieu de mener au choix des artisans, avant que le visiteur ne choisisse
   des artisans. Côté serveur, `sendRequest` (`request-actions.ts`) refuse toujours l'envoi
   (`requestsOpen` inchangé). Les tests de bout en bout gardent l'accès complet
   (`NEXT_PUBLIC_MENAO_FULL_ACCESS=true`) ; le comportement fermé est vérifié par les tests
   unitaires de `requestStepOpen`.
3. **Saisie (`NeedForm`, variante « search »).** Grande carte (photos, Urgent, dictée, « Trouver
   mon artisan » dans la barre ; sous la carte sur téléphone), mention vie privée, huit métiers puis
   « Tous les métiers ». La colonne « Ce que MENAO comprend » montre ce que la saisie comprend en
   direct (`suggest-need`, ADR 0179) ou, à défaut, l'aperçu illustratif de l'exemple choisi ; les
   exemples et Clara remplissent la saisie par `SearchBridge` (contexte client de la page). Les
   variantes « page » (partenaires, espace client) et « hero » (accueil du particulier) sont
   inchangées. Le titre h1 reste celui du site.
4. **Critères.** Fil d'étapes (Décrire, Vérifier, Choisir vos artisans, Envoyer ; « Étape 2 sur 4 »
   sur téléphone), description dans un bandeau sombre, « L'essentiel » en cartes avec badge
   « Détecté », délai en quatre cases, « Votre chantier » en grille (travaux et pièces en
   pastilles, lieu et surface en choix immédiats, budget facultatif, zone photos toujours visible),
   autres métiers en grosses pastilles à cocher, colonne « Votre projet » collée à droite ; barre
   fixée en bas de l'écran sur téléphone.
5. **Calculs dans `packages/core`** (`request-review.ts`) : jauge « Demande complétée »
   (`requestCompletion` : métier, ville, délai, travaux, lieu, surface et photos comptent pour un
   chacun ; budget facultatif et autres métiers exclus) et badges « Détecté » (`detectedCriteria` :
   métier ou ville encore égaux à ce que l'analyse a relevé dans `projects.ai_analysis`).

## Conséquences

- Les quatre types de lieu (appartement, maison, jardin, entreprise) et les quatre tranches de
  surface du référentiel restent proposés, là où la maquette en montrait deux et trois.
- Le pictogramme de Clara est son avatar (ADR 0430) plutôt que l'initiale de la maquette.
- Rien à migrer ni à déployer côté Supabase.
