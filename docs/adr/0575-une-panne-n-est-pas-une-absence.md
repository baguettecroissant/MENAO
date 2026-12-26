# ADR 0575 : une panne passagère n'est pas une donnée absente (F-406)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Les pages lisaient la base en ne regardant que `data`. Quand la base répondait une erreur d'une
seconde (503, délai dépassé), `data` valait `null` et la page concluait à une absence :

- « Cette page est introuvable » sur un devis, un avenant ou un chantier bien réels ;
- éditeur de devis ouvert **vide** alors qu'un brouillon existe, que l'enregistrement automatique
  pouvait ensuite écraser ;
- artisan validé renvoyé vers son inscription.

La bibliothèque Supabase reprend d'elle-même les lectures de tables (GET), pas les fonctions (POST).

## Décision

- `isPassingReadFailure` (`packages/core`) distingue la panne (aucune réponse, 408, 429, 5xx, session
  échue) du refus ou de l'absence, qui restent traités comme avant.
- `mustRead` (`apps/web/src/lib/supabase/must-read.ts`) refait la lecture une fois après 300 ms, puis
  laisse remonter l'erreur : page « Réessayer » et Sentry, avec le code seulement (règle 11).
- Posé sur les lectures dont dépend toute la page : compte de l'artisan et du commercial, chantier,
  demande, devis et son brouillon, avenant, appel d'offres et son relevé, dépense, messages, appel de
  la secrétaire, chantier et devis du particulier, devis ouvert par lien.
- Navigation sans serveur : si la lecture envoyée avec la page échoue, l'écran refait la sienne.
- `PageLoading` propose « Réessayer » au bout de 12 secondes, au lieu d'attendre sans fin.

## Conséquences

- Une lecture secondaire (suggestions, compteurs) peut toujours manquer sans bloquer la page.
- Toute nouvelle page qui peut répondre « introuvable » ou rediriger d'après une lecture passe par
  `mustRead`. Jamais pour une écriture.
