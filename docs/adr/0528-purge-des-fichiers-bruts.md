# ADR 0528 — Purge quotidienne des fichiers bruts abandonnés dans « uploads » (F-43)

- Statut : accepté
- Date : 23 décembre 2026
- Suite des ADR 0007, 0009 et 0176, qui laissaient cette purge à faire.

## Contexte

Tout fichier passe d'abord par le bucket privé `uploads` (`uploads/<user_id>/<uuid>`), puis
`process-upload` ou `expense-inbox` le vérifie, le range et retire le fichier brut. Depuis la lecture
automatique (ADR 0176), un document est déposé dès qu'il est choisi. Si l'artisan ferme l'onglet ou
l'application sans l'envoyer, le fichier brut, souvent une pièce d'identité ou une attestation, reste
dans `uploads` sans limite de durée.

Supabase bloque la suppression directe dans `storage.objects` : elle passe par l'API Storage.

## Décision

- **Chaque nuit, à 4 h 05 UTC, les fichiers de `uploads` créés il y a plus de 24 heures sont
  retirés**, quel que soit leur usage (documents, photos, dépenses, CV…). Un fichier abandonné reste
  donc 48 heures au plus.
- **La base liste** : `stale_uploads(p_limit)`, réservée à la clé serveur, les plus anciens d'abord.
- **La base appelle** : `app.dispatch_uploads_purge()` (pg_cron `menao-purge-uploads`, pg_net),
  seulement s'il y a un fichier à retirer. Comme pour `rge-check`, l'adresse et le secret partagé sont
  ceux de `notify` (Vault : `menao_notify_url`, `menao_notify_secret`) : aucun secret à ajouter.
- **L'Edge Function retire** : `purge-uploads` (sans jeton, secret comparé à temps constant) reprend
  la liste par lots de 100 et les retire par l'API Storage, pendant 110 secondes au plus. Un échec
  arrête la purge ; le reste part la nuit suivante.
- **Journaux** : le nombre de fichiers retirés et, en cas d'échec, un code technique. Jamais un nom de
  fichier, qui contient l'identifiant du compte ; il ne passe pas non plus dans l'appel de la base.

## Conséquences

- **Écran laissé ouvert plus de 24 heures, puis envoyé** : le fichier n'est plus là. Le message
  existant invite à réessayer (« Le fichier n'a pas été reçu. Réessayez. » sur le site) ; au pire,
  l'artisan choisit de nouveau son document.
- **Test pgTAP** `266_purge_uploads` : délai, bucket, droits, appel et planification.
- **Après la fusion** : `db push` et déploiement de `purge-uploads`, sur staging puis en production.
  L'ordre n'a pas d'importance : sans la fonction, l'appel de la nuit échoue sans effet.
- Le premier passage retire aussi les fichiers déjà abandonnés.

## Écarté

- **Appel de l'API Storage directement depuis la base** : la clé serveur devrait être copiée dans
  Vault, alors que l'Edge Function en dispose déjà.
- **Parcourir les dossiers avec l'API Storage** : un appel par compte, là où une requête suffit.
