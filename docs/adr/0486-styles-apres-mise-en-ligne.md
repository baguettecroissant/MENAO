# ADR 0486 — Styles disparus après une mise en ligne (F-293)

Date : 15/12/2026 · Statut : accepté

## Contexte

Le 15/12/2026, un associé a ouvert menao.fr sur son iPhone et a vu la page sans aucune mise en
forme. Le site en ligne était sain. Chaque mise en ligne sur Cloudflare Workers (OpenNext,
ADR 0407) remplace les fichiers de `/_next/static` par de nouveaux noms et retire les anciens
(404). Un onglet resté ouvert depuis avant la mise en ligne, réaffiché par Safari depuis sa
mémoire, réclame les anciennes feuilles de style : le texte s'affiche, sans style.

## Décision

Un court script dans le `<head>` de la mise en page racine (`lib/style-recovery.ts`) recharge la
page une fois quand une feuille de style de `/_next/static` ne se charge pas (événement `error`,
ou feuille absente au chargement). Garde-fou : au plus un rechargement par minute
(`sessionStorage`), pour ne pas boucler si la panne a une autre cause.

Écarté pour l'instant : la protection contre les décalages de versions d'OpenNext (garder les
anciennes versions en ligne), plus lourde à mettre en place et à maintenir.

## Conséquences

- Le visiteur voit un rechargement au lieu d'une page cassée ; la navigation interne profite du
  même filet si une feuille de l'ancienne version manque.
- Script en ligne permis par la CSP actuelle (`script-src 'unsafe-inline'`).
