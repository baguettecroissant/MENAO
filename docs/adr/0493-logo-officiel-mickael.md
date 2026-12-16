# 0493 — Logo officiel : version de Mickaël

- Statut : accepté (16/12/2026)
- Fonctionnalité : F-300

## Contexte

Le logo du site (ADR 0094) était un symbole redessiné d'après les maquettes, suivi du mot « menao »
écrit avec la police du site. Le 16/12/2026, la version officielle envoyée par Mickaël a été retenue :
symbole plus épais, dégradé horizontal (foncé à gauche, clair à droite), mot géométrique avec un « a »
à un étage. Aucun fichier source (SVG, police) n'est disponible : seule une image 1600 × 498.

## Décision

- Le logo est redessiné en vectoriel d'après cette image (`components/brand/logo-paths.ts`) :
  symbole ajusté géométriquement (toit et sourire au trait, même repère 32 × 28 qu'avant), mot
  « menao » tracé en contours (repère 496 × 90), sans dépendre d'une police.
- `Logo`, `LogoMark` et le nouveau `LogoWordmark` s'en servent ; les copies du symbole (QR à la
  marque, cartes de visite, écran d'analyse, badge des fiches) reprennent les mêmes tracés.
- Favicon, icônes d'écran d'accueil, logo des e-mails, bannières partenaires et images de partage
  sont refaits avec ce logo.

## Conséquences

- Si Mickaël fournit un jour le fichier source, il suffit de remplacer les tracés de `logo-paths.ts`.
- L'application native garde l'ancien logo jusqu'au prochain build décidé par l'équipe.

## Complément du 16/12/2026 : fichiers vectoriels officiels

- Le redessin d'après l'image donnait des lettres irrégulières (courbes en facettes) et le cadre
  du mot rognait le bas des lettres rondes. Les fichiers vectoriels « MENAO V3 » (couleur, blanc,
  bleu et blanc) ont été fournis le jour même : leurs tracés remplacent le redessin.
- Symbole : deux formes pleines (plus de trait), dégradé `#3156f9` → `#7691ff` ; mot dans un
  repère 720,67 × 130. Les SVG du logo ne rognent plus leur contenu (`overflow="visible"`).
- `LOGO_SYMBOL_DRAWN` garde une version au trait pour la seule animation où le logo se dessine.
- Avant toute mise en ligne d'un logo : contrôle en gros plan (×6) de l'en-tête et du pied de page.
