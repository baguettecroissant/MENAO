# ADR 0565 : une nouvelle version du DPGF garde les prix et montre ce qui change (F-396)

- Statut : accepté
- Date : 2026-12-26

## Contexte

Pendant une consultation, l'architecte renvoie souvent son DPGF modifié (« indice B ») : une quantité
corrigée, un poste ajouté, un autre retiré. L'artisan devait créer un nouvel appel d'offres et tout
rechiffrer, sans savoir ce qui avait changé. C'est là que les erreurs se glissent : un poste ajouté
passe inaperçu, et il est dû au forfait.

## Décision

- **Un bouton « Nouvelle version »** à côté de l'origine du DPGF. Le fichier déposé est lu, puis
  comparé à ce qui est à l'écran, saisies non enregistrées comprises. Rien ne change avant
  « Remplacer le DPGF ».
- **La comparaison est un calcul, sans IA** (`packages/core/src/dpgf-version.ts`). Un poste se
  retrouve à son texte, même renuméroté ou déplacé ; à défaut, à un texte proche dans le même lot, plus
  facilement sous le même numéro. À texte égal, le lot, le titre au-dessus, le numéro et l'unité
  départagent.
- **Ce qui est repris** : le prix, sauf si l'unité a changé ; la quantité retenue par l'entreprise, sauf
  si l'architecte a changé la sienne (elle se reprend alors d'un clic) ; les postes ajoutés par
  l'entreprise, à la fin de leur lot ; la TVA, les plans et le cahier des charges reliés. Les postes
  nouveaux reçoivent un prix comme à la première lecture.
- **Ce qui a changé reste signalé sur la page** jusqu'à « C'est vu » : la valeur d'avant sur chaque
  ligne, un filtre « Modifiés », la liste des postes retirés, le total d'avant.
- Moins de la moitié des postes retrouvés : le fichier est sans doute celui d'un autre projet, on le dit.
- **La base remplace tout en une fois** (`artisan_replace_tender_dpgf`). Une ligne reprise garde son
  identifiant. L'ancien fichier est effacé : l'Excel rendu à l'architecte est sa dernière version.
- `tender-sheet` gagne l'action `read` : la lecture de l'import, sans rien enregistrer. Un PDF passe
  d'abord par la lecture du tableau dans le navigateur (ADR 0562).

## Conséquences

- La migration précède la fonction, puis le site. Sans la migration, le bouton n'apparaît pas.
- Un seul état d'avant est gardé : une troisième version se compare à la deuxième.
- Un poste réécrit de fond en comble apparaît comme retiré puis nouveau : c'est voulu, son prix est à
  revoir.
- Les DPGF faits depuis des plans ne sont pas concernés : une nouvelle version d'un plan s'ajoute au
  dossier (ADR 0561).
