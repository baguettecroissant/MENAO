# 0523 — La recherche d'entreprise a un secours : l'INSEE (F-340)

Date : 22/12/2026

## Contexte

À l'inscription, l'artisan retrouve son entreprise par son nom dans l'annuaire de l'État (API
Recherche d'entreprises, ADR 0110). Le 22/12/2026, cette API répondait « 503 » à toutes les
recherches, même appelée sans passer par MENAO ; le 16/11, une sur trois restait sans réponse. L'écran
proposait de réessayer ou de saisir le SIRET : beaucoup d'artisans ne l'ont pas sous la main, et
croient que MENAO est en panne.

## Décision

- **L'annuaire de l'État reste le premier choix** : gratuit, sans clé, et il donne les dirigeants.
- **S'il échoue, ou ne répond pas en 5 secondes, la même recherche passe par l'INSEE** (API Sirene,
  déjà utilisée par `sirene-check`). Rien ne change à l'écran. Pendant la minute qui suit une panne,
  l'INSEE est demandé d'abord.
- **Edge Function `company-search`** : la clé de l'INSEE reste sur le serveur. Ouverte sans session
  (l'artisan n'a pas encore de compte), avec une limite par adresse IP (15 par minute) et une limite
  commune (20 par minute) : le quota de l'INSEE est de 30 par minute pour tout MENAO, et la
  vérification du SIRET passe avant. Les réponses sont gardées 5 minutes en mémoire. La recherche
  n'est ni enregistrée ni écrite dans les journaux.
- **Même format de réponse que l'annuaire** (`packages/core/src/sirene-search.ts`) : le site et
  l'application la lisent sans code propre au secours. Les noms les plus proches d'abord, le
  bâtiment avant les autres activités, les entreprises fermées en dernier.
- **Une seule logique pour le site et l'application** (`createCompanySearch`, `packages/validation`),
  à la place de deux copies.

## Limites

- **L'INSEE ne donne pas le dirigeant d'une société** : « Êtes-vous le dirigeant ? » est posée sans
  nom. Un entrepreneur individuel, lui, est bien reconnu.
- **Le Kbis vérifié au registre** (ADR 0217) dépend toujours de l'annuaire : il se fait à son retour,
  par la relance existante (ADR 0354).
- **Position du siège** : calculée depuis les coordonnées Lambert 93 de l'INSEE, en métropole
  seulement. Outre-mer, l'artisan saisit son adresse.
- **L'import de prospects de l'équipe** garde l'annuaire seul : il parcourt des départements entiers,
  ce que le quota de l'INSEE ne permet pas.

## Écarté

- **Un second annuaire privé** : payant, pour le même contenu.
- **Interroger l'INSEE en même temps que l'annuaire** : le quota serait consommé même sans panne.
