# ADR 0549 — Cartes de visite : le papier et l'outil du métier

- Statut : accepté (26/12/2026)
- Fonctionnalité : F-379 (remplace les modèles de l'ADR 0299)

## Contexte

Les quatre modèles du lot 39 (dégradés, sourire, bleu vif, label) parlaient surtout de MENAO : le
même motif pour un plombier et pour un paysagiste, la marque plus grande que l'entreprise. Demande
du 26/12 : « le design laisse à désirer », à moderniser sans trop en faire.

## Décision

- **Quatre papiers**, recto et verso, au choix de l'artisan :
  - **Relief** (par défaut) : papier blanc d'où sort l'outil du métier principal, comme gaufré ; au
    verso, le même outil en creux dans le bleu MENAO ;
  - **Nuit** : le même relief sur un papier bleu nuit ;
  - **Affiche** : le nom de l'entreprise en très grand, sur le bleu MENAO ;
  - **Plan** : le nom tracé et coté comme sur un plan, les métiers à la place de la cote.
- **Un objet par métier** : quatorze outils, plus un casque de chantier pour le reste
  (`cardObject`). L'outil suit le premier métier de la fiche ; la carte écrit tous les métiers.
- **Conseillers** : une seule carte, qui n'est qu'à eux. Nice, où MENAO est né, gravée dans le papier
  blanc au recto ; la même ville la nuit au verso, sous le QR code. Jamais « Artisan vérifié ».
- **La géométrie est dans `packages/core`** (`fitCardName`, `cardPlan`, `drawBrandQr`), partagée par
  le site et l'application : un nom long choisit sa taille et ses lignes au même endroit. Le dessin
  reste propre à chaque écran (HTML d'un côté, React Native de l'autre).
- **QR code à la marque partout**, y compris dans l'application, qui avait gardé un QR code
  ordinaire. Le petit du recto n'a ni symbole ni forte correction d'erreur : moins de carrés, donc
  des carrés plus gros, lisibles de plus loin que l'ancien à l'impression.
- **À l'écran, la carte est posée sur une table au soleil** : la vraie carte, à l'échelle, et non une
  image. Sur le site, elle se penche sous la souris ; dans l'application, un glissement la retourne.
  Sans mouvement si l'appareil le demande.
- **Impression** : inchangée dans son principe (deux pages A4, rectos puis versos, 85 × 55 mm, `zoom`
  et non `transform`). Les fonds sont dessinés comme des images : ils s'impriment même quand le
  navigateur n'imprime pas les arrière-plans.
- **À la bonne taille depuis Safari** (`print-scale`, `globals.css`) : son moteur, sur Mac comme sur
  iPhone et iPad, imprime 1 px sur 0,8 point au lieu de 0,75. Les cartes sortaient à 90,7 mm, la
  dernière rangée sur une autre feuille, et le QR code du mémo des conseillers coupé en deux. La même
  règle sert aux trois documents A4 du site (cartes, mémo, relevés) ; mesuré après correction :
  170,0 × 275,1 mm pour dix cartes.
- **Sur iPhone et iPad, huit cartes par feuille** (variante `ios:`, `A4Page`) : Apple y impose ses
  marges et un pied de page, qui ne laissent que 181 × 248 mm. Toute marge `@page` y agrandit le
  document entier : elle n'est donnée qu'aux autres navigateurs. `zoom` n'y réduit pas les lettres :
  `text-size-adjust` les met à la même échelle. Enfin, un iPhone imprime la mise en page de son
  écran : les classes `print:` redonnent celle de la feuille. Mesuré : 170,1 × 220,1 mm pour huit
  cartes, mémo sur une page.
- Une ancienne adresse `?modele=signature` (ou `sourire`, `bleu`, `label`) retombe sur Relief.

## Conséquences

- Les images des outils existent en trois versions (blanc, bleu en creux, nuit), en WebP : moins de
  1 Mo ajouté à l'application ; sur le site, seules celles de l'artisan sont chargées.
- Ajouter un métier au référentiel : il porte le casque tant qu'un outil n'est pas dessiné.
- Règle 10 inchangée : ni impression ni commande dans l'application.
- Commande chez un imprimeur : toujours pas construite.
