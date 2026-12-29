# ADR 0636 : la taille des chantiers se choisit juste après les métiers

- Statut : accepté
- Date : 29/12/2026
- Fonctionnalité : F-473

## Contexte

La fourchette de budget des chantiers (F-334) existait seulement à la fin du dossier, dans un bloc
facultatif. La plupart des artisans ne la voyaient pas et recevaient des demandes trop petites ou
trop grosses pour eux.

## Décision

- L'inscription express gagne une étape, « Quelle taille de chantiers ? », la deuxième sur six, sur
  le site comme dans l'application.
- L'étape est déjà remplie (« de 0 € à sans limite ») : un artisan qui prend tout continue d'un geste.
- `draft.jobRange` vaut `null` tant que l'étape n'a pas été vue. Les liens préparés par un
  commercial ou une campagne s'ouvrent donc dessus, même si les métiers sont déjà connus.
- La fourchette part avec les métadonnées du compte (`job_range`, en centimes). La base la relit
  (`app.apply_artisan_signup_job_range`) et ignore toute valeur hors du barème : une fourchette
  invalide ne bloque jamais la création du compte.
- Le même réglage reste modifiable dans le dossier et dans l'espace artisan.

## Conséquences

- La migration `20270205090000` passe en production avant le site : sans elle, le choix fait à
  l'inscription serait ignoré.
- Une ancienne version de l'application n'envoie pas la fourchette : l'artisan reçoit alors toutes
  les tailles, comme avant.
