# ADR 0460 — Chaque appui répond du premier coup (F-264, lot 3 du test de A à Z)

Date : 09/12/2026 · Statut : accepté

## Contexte

La première passe du test de A à Z a relevé onze appuis « sans effet » ou très lents (points 31,
32, 40, 84, 90, 98, 102, 104, 110, 123 et 133) : bouton sous le clavier, dictée qui ne part pas
après l'autorisation du micro, sélecteur de photos qui ne s'ouvre pas, bouton central de la barre
d'onglets inerte, « Payer maintenant » sans retour visuel, lecture des plans sans redirection.

## Décisions

1. **Pied d'écran au-dessus du clavier** : `FicheScreen` et `Screen` remontent leur pied
   (« Enregistrer », « Suivant : aperçu ») au-dessus du clavier dès qu'ils en ont un ; sans pied,
   le contenu défile au-dessus du clavier (`automaticallyAdjustKeyboardInsets`), pour atteindre
   « Signaler la levée » ou « Publier ma réponse » sans fermer le clavier d'abord.
2. **Dictée** : après une autorisation du micro donnée à l'instant, la capture part d'elle-même
   (petit délai, un nouvel essai en cas d'échec).
3. **Photos** : le sélecteur s'ouvre une fois la boîte « Appareil photo / Mes photos » fermée
   (iPhone) ; la photo est rendue telle quelle par le système (pas de conversion d'attente), puis
   réduite au dépôt comme avant ; dans la conversation, la photo s'affiche aussitôt avec
   « Envoi… ».
4. **Bouton central** de la barre d'onglets : son dessin ne capte plus les touchers.
5. **Pages de paiement et de réception du particulier** : écran de chargement dès le clic.
6. **Longs appels à l'IA lancés par le navigateur** : la lecture des plans et « Demander à MENAO »
   appellent directement les fonctions `tender-sheet` (CORS ajouté, origines de `SITE_URLS`) et
   `plan-chat`, avec le jeton de l'utilisateur : Cloudflare coupe une réponse du site au-delà de
   100 s, et la page restait sans suite. La base vérifie entreprise, formule et quota comme avant ;
   l'action serveur ne fait plus que créer l'appel d'offres. La relecture de la conversation en
   base (ADR 0459) reste en secours.

## Non retenu

- Point 133 : un appui pendant l'élan d'un défilement l'arrête (comportement normal de l'iPhone) ;
  la bulle d'Expo n'existe qu'en développement.

## Conséquences

- Après fusion : déployer `tender-sheet` sur staging (CORS).
