# ADR 0618 : le portrait de la secrétaire suit la voix choisie

Date : 29/12/2026. Fonctionnalité : F-457. Remplace la partie « un combiné par voix » de l'ADR 0536.

## Contexte

L'artisan choisit la voix de sa secrétaire parmi deux voix de femme et deux voix d'homme. Chaque voix
était représentée par un combiné de téléphone de couleur. L'assistante a depuis un portrait (F-452).

## Décision

- Deux portraits seulement, dans le même style (médaillon d'émail) : une femme, celui de Manon, et un
  homme. Le portrait affiché dépend de `gender` dans le catalogue des voix (`secretary-voice.ts`).
- Partout où la voix est représentée : choix de la voix, page Secrétaire, branchement de la ligne, fiche
  d'un appel, sur le site et dans l'appli.
- L'assistante de l'espace artisan (« Demander à Manon ») garde son prénom et son portrait : son nom
  ne dépend pas de la voix qui répond au téléphone.
- Les deux personnes sont imaginées ; elles ne représentent personne.
