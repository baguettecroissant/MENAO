# 0533 — Des passants qui marchent sur la promenade de l'accueil (F-351)

Date : 24/12/2026

## Contexte

Dans la ville de l'accueil (ADR 0525), les voitures roulent, les oiseaux planent, mais les passants
étaient peints dans le décor : des silhouettes figées au milieu d'une scène animée. On veut une
promenade vivante, et un clin d'œil discret qui donne envie de rester : un cycliste maladroit.

## Décision

- **Une planche d'images calculée avec la ville** (même lumière, même moteur) : seize marcheurs, deux
  chiens, quatre cyclistes, et le film d'une chute. La même planche sert le jour, le soir et la nuit,
  teintée par le shader. Environ 400 Ko sur grand écran, 220 Ko sur téléphone, chargés après le
  premier affichage.
- **Un seul dessin par trottoir** (`Crowd`) : les personnages sont des exemplaires d'un même
  rectangle. Leur pas suit la distance parcourue, les pieds ne glissent donc pas. Ils passent derrière
  les chaises bleues, contournent le téléphone, prennent son ombre et la lumière des lampadaires.
- **Rien n'est tiré au sort** : l'image d'attente et le décor animé montrent la même scène.
- **Le cycliste maladroit** zigzague, tombe en douceur, se relève, s'époussette, ramasse son chapeau
  et repart. Sept secondes après l'arrivée du décor, puis une fois par tour de 84 secondes. Il est
  loin de la recherche, et les départs sont choisis pour que personne ne le cache.
- **Jamais personne près de l'échafaudage** : une chute n'est drôle que sur un vélo.

## Limites

- Sans carte graphique, ou quand le visiteur demande moins de mouvement, l'accueil garde ses images
  fixes, refaites avec les nouveaux passants.
- Changer la composition de la ville demande de recalculer la planche : le moteur et les commandes
  sont hors Git, dans `medias/ville-3d`.
- Déplacer la chute ou les départs oblige à revérifier que personne ne passe devant.
