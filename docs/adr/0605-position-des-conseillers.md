# ADR 0605 : la position du téléphone est autorisée pour MENAO (F-441)

- Statut : accepté
- Date : 2026-12-27

## Contexte

L'en-tête `Permissions-Policy` posé au premier jour interdisait la position sur toutes les pages (`geolocation=()`). La tournée (ADR 0394) et « Près de moi » (ADR 0452), ajoutés ensuite, la demandent : le navigateur refusait avant même de poser la question, et le conseiller lisait « autorisez-la dans les réglages du téléphone », ce qui n'y changeait rien. Les essais ne passaient que par « Depuis une commune ».

## Décision

- `geolocation=(self)` : MENAO peut demander la position, aucun site intégré ne le peut. Le navigateur demande toujours l'accord de la personne.
- L'en-tête vaut pour tout le site : l'espace des conseillers change d'écran sans recharger la page, c'est l'en-tête de la première page ouverte qui compte.
- « Autour de moi » est choisi d'avance : « Proposer une tournée » est donc actif tout de suite, demande la position, puis propose. Sans accord, on passe au choix d'une commune avec l'explication.
- La position n'est toujours ni enregistrée ni journalisée (ADR 0394, ADR 0452).

## Conséquences

- L'essai `terrain.spec.ts` propose une tournée avec une position autorisée : un en-tête trop strict le ferait échouer.
- Toute fonction qui demande un accès au téléphone (position, caméra, micro) commence par cet en-tête.
