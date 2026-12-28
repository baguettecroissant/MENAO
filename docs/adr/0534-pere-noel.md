# 0534 — Le Père Noël au-dessus de la ville de l'accueil (F-352)

Date : 24/12/2026

## Contexte

Pour Noël, l'accueil doit montrer le Père Noël, son traîneau et ses rennes traverser le ciel de la ville
et larguer des cadeaux. Le décor est une ville calculée d'avance (ADR 0525), habitée par des passants
animés (ADR 0533). Le visiteur vient d'abord décrire ses travaux : la fête ne doit gêner ni la lecture,
ni la recherche, ni la vitesse de la page.

## Décision

- **Même fabrication que les passants** : traîneau, rennes et cadeaux sont modélisés puis calculés avec le
  soleil de la ville, dans une seule planche (16 images de galop, 12 images du Père Noël qui salue,
  6 cadeaux, 2 parachutes ; 146 Ko). Le soir et la nuit sont teintés dans la page.
- **Un seul dessin** pour tout l'équipage : attelage, rênes, étoiles, parachutes et ombres sont recalculés
  à chaque image et envoyés d'un coup à la carte graphique (`santa.ts`). La trajectoire et la chute des
  cadeaux sont à part, sans dessin (`santa-flight.ts`).
- **Le vol suit la mise en page** : il part du ciel libre à gauche du titre, passe sous le texte au ras des
  toits, devant le téléphone, puis remonte à droite. Il ne passe jamais derrière un titre ni un paragraphe ;
  il s'efface dès que le récit commence.
- **Les cadeaux** (dont un marteau et une clé) descendent en parachute et se posent sur le toit du palace, la
  promenade et les galets, jamais près de l'échafaudage. L'un d'eux arrive à côté du cycliste maladroit.
- **Fréquence** : un passage à l'arrivée sur la ville, de jour comme de nuit, puis un toutes les 42 secondes.
- **Saison** : du 1er décembre au 1er janvier inclus, chaque année (`season.ts`). Le code et la planche ne sont
  demandés qu'à cette période, une fois la ville affichée : aucun poids le reste de l'année. Si leur
  chargement échoue, la ville continue sans lui.

## Limites

- Sans carte graphique, avec les mouvements réduits ou l'économie de données, l'accueil garde ses images
  fixes, sans Père Noël.
- Retiré de l'accueil le 28/12/2026 (`SANTA_FLIES` à `false` dans `season.ts`). Il ne revient pas tout
  seul en décembre : il faut le remettre à `true`.
- Le moteur qui fabrique la planche est rangé avec celui de la ville, hors du dépôt.
