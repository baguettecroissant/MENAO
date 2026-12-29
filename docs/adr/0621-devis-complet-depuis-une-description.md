# ADR 0621 : un devis complet à partir d'une description (F-460)

Date : 29/12/2026. Complète l'ADR 0620.

## Contexte

Sur un chantier, l'artisan décrit en deux phrases ce qu'il voit et demande le devis. Jusqu'ici Manon
n'écrivait que ce qu'il dictait, ligne par ligne. Il attend d'elle le travail d'un métreur : penser à
la protection, à la dépose, à l'évacuation, calculer les surfaces, proposer un prix.

## Décision

**Dicté ou décrit.** Des lignes dictées restent les siennes : rien n'est ajouté. Une description ouvre
le devis complet : toutes les lignes utiles, dans l'ordre du chantier, avec leurs quantités calculées.

**Le prix vient, dans l'ordre**, de ce qu'il dit, de sa bibliothèque, de ses anciens devis, de la
bibliothèque MENAO, puis d'une estimation. Pour estimer, le modèle donne seulement des heures et un
montant d'achat pour toute la quantité ; le cœur calcule le prix avec **son** prix de l'heure et
**son** coefficient, et l'arrondit. Sans prix de l'heure réglé, la ligne reste à chiffrer et Manon
demande ce prix une seule fois : aucun prix commun à tous (décision D10).

**Rien n'est caché.** Une ligne ajoutée est marquée « proposée », un prix estimé dit ses heures et ses
fournitures, une quantité supposée garde sa supposition ; toutes portent « À vérifier ». La réponse
donne le total, ses suppositions et trois questions au plus.

**Rien ne part.** Le devis reste un brouillon ; l'envoi garde sa case à cocher (ADR 0552).

## Conséquences

- `DraftSource` gagne `estime`, `LineOrigin` gagne `added` : aucune migration, l'origine est un objet
  libre et privé, jamais lu par le client.
- `trouver_prix` cherche jusqu'à trente ouvrages en un appel.
- Le banc `artisan-agent/eval` compte sept devis complets de plus (117 cas) et accepte `--bibliotheque`
  pour chercher dans une vraie copie des ouvrages, gardée hors du dépôt.
- `spellMenaoIn` laisse le code « menao » d'une origine : sinon la ligne perdait la sienne.
- Limite : le prix d'une fourniture précise n'est pas cherché sur le web.
