# ADR 0545 — Des décors animés fluides sur téléphone (F-375)

- Statut : proposé
- Date : 25 décembre 2026
- Suite de la refonte du site (ADR 0525 et suivants). Concerne la ville de l'accueil, le chantier de `/pro`, l'immeuble, le relief, l'œil de la porte et le menu.

## Contexte
Une vidéo prise sur un iPhone montrait, en haut de l'accueil, un défilement saccadé pendant l'installation du décor, puis la page figée et l'image fixe à la place de la 3D ; des titres qui tremblaient ; le grand logo sur le titre au début du défilement ; un double téléphone entre deux images fixes ; une bande claire au-dessus de la page.

Nos contrôles (60 images par seconde sur Mac, simulateur) ne voyaient rien : le Mac a assez de mémoire. Sur un iPhone, Safari reprend la carte graphique à une page qui en demande trop. Mesuré avec le moteur de Safari, à la taille d'un iPhone : 196 Mo pour la ville, 106 à 175 Mo pour le chantier, et 200 à 300 ms d'affilée sans que la page puisse répondre.

## Décision
**Moins de mémoire, jamais gardée**
- Les images sont lues dans un programme de fond (`decors/pixels`) et envoyées en octets à la carte graphique, puis rendues aussitôt. Rien ne reste en double.
- Un décor part une fois la page chargée et à moins d'un écran ; il se tait hors de vue ; il rend tout au-delà de trois écrans et quand la page s'en va (`decors/life.ts`, commun à tous les décors).

**Jamais de page bloquée**
- Les programmes de dessin se préparent en parallèle (`decors/gl.ts`) : on ne les interroge pas avant qu'ils soient prêts, leurs emplacements sont écrits d'avance.

**La 3D prend la suite de l'image fixe**
- Elle commence exactement sur l'image affichée, le temps d'un fondu de 0,3 s, puis rejoint la place du lecteur. Une étape traversée en moins de 90 ms ne change pas l'image : plus de double téléphone.
- Les images fixes de l'accueil sont refaites aux couleurs de la 3D, avec un format pour le téléphone et un pour la tablette debout.
- Si l'appareil reprend la carte graphique, l'image fixe revient aussitôt, et le décor retente sa chance deux fois, allégé, une fois la page immobile.

**Les textes ne bougent plus**
- Un titre tenu à l'écran l'est par le navigateur (`position: sticky`), pas par un script. Il s'allume et s'éteint, sans se déplacer.
- Dans le menu, le logo et le bouton partagent la même place : l'un s'efface avant que l'autre n'arrive.
- La couleur au-dessus de la page suit celle du ciel.

## Mesures (moteur de Safari du Mac, 390 × 844)
| | Avant | Après |
|---|---|---|
| Accueil, mémoire graphique au plus haut | 196 Mo | 85 Mo |
| Accueil parcouru en entier, à la fin | 184 Mo | 61 Mo |
| `/pro`, mémoire graphique au plus haut | 175 Mo | 136 Mo |
| `/pro`, plus long blocage à l'installation | 294 ms | 7 ms |

## À retenir
- Tout décor en trois dimensions passe par `liveDecor`, `openReader`, `createProgram` et `linked`.
- Contrôler aussi : la mémoire, le début du défilement image par image, le défilement pendant l'installation, la perte de la carte graphique, et les images fixes seules (mouvement réduit).
- Un vrai iPhone reste le juge final : ni le Mac ni le simulateur ne reproduisent sa limite de mémoire.
