# 0535 — Espace particulier : la baie à l'heure de Nice, de vrais objets dans un logiciel neutre (F-353)

Date : 24/12/2026

## Contexte

Le site public a sa nouvelle identité (ville calculée en 3D, objets réels, papier, mètre ruban : ADR 0525
à 0534). L'espace particulier gardait l'ancienne : bandeau de lumière (ADR 0436), pictogrammes pastel,
emojis. Un client passe de l'un à l'autre en se connectant ; il doit rester chez MENAO. Mais il y revient pour
agir (signer, payer, suivre) : un décor partout gênerait la lecture.

## Décision

- **Le logiciel reste neutre** : fond crème, cartes blanches, Inter. Un objet réel n'apparaît que s'il porte un
  sens (la chose à faire, l'étape, le document), jamais comme ornement répété.
- **Une seule grande image, sur les deux pages d'entrée** (« Bonjour » et « Démarrer un chantier ») : la baie, vue
  des toits. Elle est à l'heure qu'il est à Nice : aube, jour, soir, nuit, d'après la hauteur du soleil calculée
  dans `packages/core` (`sky-moment.ts`, testée). Quatre images fixes par format ; aucune 3D dans l'espace.
- **Des repères sur la baie** montrent les chantiers du client. Ils s'effacent d'eux-mêmes si un prénom long ou un
  petit écran les rapproche du texte. Leurs mots, déjà lus sur les cartes, sont posés par la feuille de style.
- **L'avancement d'un chantier est un mètre ruban**, les avis se notent en le tirant (le champ reste un curseur
  natif, clavier et lecteurs d'écran compris). Une étape faite est cochée au crayon.
- **« Mon logement » est une façade** : l'étage du client s'allume à mesure que sa fiche se remplit, la plaque
  émaillée porte son numéro de rue.
- **Les documents sont du papier** : devis et procès-verbal sur une feuille à trombone, tampon « Signé » une fois
  signés. Le contenu, les montants et les numéros viennent des mêmes données qu'avant.
- **États vides, attentes et étapes** : les mêmes objets partout (`components/objects/`), y compris dans les autres
  espaces qui partagent ces composants.

## Limites

- Aucun texte, prix, calcul ni règle n'a changé ; aucune migration, aucune dépendance.
- Les mouvements (mètre qui se déroule, lumières, tampon) s'arrêtent avec les mouvements réduits.
- L'accueil de l'application native garde sa présentation propre (ADR 0437 à 0439).
- Le bandeau de lumière du lot 97 (ADR 0436) est remplacé ; ses images sont conservées hors du dépôt.
- Les images sont calculées par le moteur de la ville, rangé hors du dépôt.
