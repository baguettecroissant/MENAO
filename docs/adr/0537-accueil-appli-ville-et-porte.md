# 0537 — Application : la ville, la porte et l'œil dès l'ouverture (F-355)

Date : 25/12/2026

## Contexte

Le site a sa nouvelle identité (une ville au bord de la mer, la porte bleue, le mètre, le crayon). Les écrans
d'entrée de l'application gardaient l'ancienne : fonds dégradés, icônes dans des carrés pastel, photos génériques.
C'est pourtant la première impression de quelqu'un qui installe MENAO.

## Décision

- **Bienvenue** : un seul mouvement en trois pages. La ville du site, à l'heure de Nice ; on s'approche d'une
  porte et l'œil s'ouvre sur l'artisan qui attend ; on passe au travers et on est dans une salle de bain qui se
  refait, une étape du mètre à la fois. Le doigt commande le trajet, dans les deux sens.
- **Accueil sans compte** : la ville en haut, la promesse écrite sur le ciel, la saisie posée au bord de la mer.
  Dessous, l'œil de la porte et trois contrôles cochés au crayon, les métiers, puis « Comment ça marche » qui se
  joue quand on y arrive.
- **Un cadre commun** (`SceneScreen`) pour les écrans qui ouvrent une porte : photo bord à bord sous l'heure, puis
  la feuille crème arrondie. La clé pour le compte (son porte-clés se balance à chaque étape), une lettre qui sort
  de la fente pour un code ou un lien reçu par e-mail, la sacoche pour les artisans, la cour pour « Votre profil
  est créé », avec l'enseigne émaillée de l'entreprise.
- **Projet gardé** : le projet sur une feuille de bloc-notes, la lettre à moitié glissée dans la porte ; elle
  tombe dans la fente quand « C'est noté ! ».
- **Les écrans de travail restent sobres** : les étapes de l'inscription, le dossier et l'accueil d'un client
  connecté (« ancienne + bleu », ADR 0437 à 0439) ne changent pas.

## Technique

- Images fixes en WebP (2 Mo en tout), tirées du même moteur que la ville du site et des mêmes photos de porte ;
  aucune 3D, aucune vidéo, aucune dépendance de plus. Les mouvements sont des transformations sur le fil de
  l'interface (Reanimated).
- iOS dessine un rond découpé à sa taille de mise en page, puis l'agrandit : la lentille de l'œil est donc posée à
  sa taille finale et réduite, jamais l'inverse, sinon elle est floue.
- « Réduire les animations » : tout est posé d'emblée à son état final.
- `skyMoment` (`packages/core`) donne la lumière du moment, comme pour les espaces du site.

## Limites

- Aucun texte, aucune règle, aucun appel au serveur n'a changé ; toujours aucune formule ni achat dans
  l'application (règle 10).
- Visible sur les téléphones à la prochaine version envoyée aux magasins d'applications.
