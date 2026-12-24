# 0539 — Fiche de l'artisan : devant chez lui (F-358)

Date : 25/12/2026

## Contexte

La fiche publique d'un artisan (`/artisans/…`) et sa version dans la recherche sont les pages que le
particulier lit avant d'écrire, que l'artisan partage et que les conseillers montrent. Elles gardaient
l'ancien style : cartes blanches, bandeau d'illustration quand l'artisan n'a pas de photo (ADR 0351),
pastilles vertes. Quelques pages isolées, ouvertes par un lien reçu par SMS ou par e-mail, étaient dans le
même cas.

## Décision

- **On arrive devant chez lui.** Un mur au soleil à la couleur de son métier (la même que la maison de la page
  de ce métier), son portrait dans un cadre de chêne, ses deux premiers chantiers dans des cadres de noyer. Sans
  photo : une plaque émaillée à ses initiales, jamais une image d'illustration. La façade d'atelier de l'espace
  commercial (ADR 0538) a été écartée : elle laisserait croire à une vraie boutique.
- **Sa porte à côté de la fiche** : la porte bleue de MENAO, une plaque de laiton à son prénom ; la lettre
  s'engage dans la fente quand on s'apprête à demander un devis. Sur un écran étroit, le bouton reste dans une
  barre au bas de l'écran, qui se pose sous la porte en fin de page.
- **Un bouton, un endroit** : le bandeau qui descendait pendant le défilement est retiré, il répétait la carte
  et la barre du bas.
- **Ce que MENAO a vérifié est coché au crayon** sur une feuille de contrôle tamponnée. Ce que l'artisan déclare
  lui-même (son diplôme) garde une icône : il n'est jamais coché.
- **Le Score MENAO au mètre ruban** ; les critères en traits de crayon.
- **« Ma fiche »** (espace artisan) montre ce haut de page tel quel, avec les crayons pour le modifier.
- **Les pages ouvertes par un lien** : la confirmation de visite affiche la date sur une éphéméride, que la
  réponse entoure ou reporte au crayon ; la réunion d'un candidat conseiller reprend la même éphéméride, qui
  suit le créneau coché ; l'accès suspendu d'un membre d'équipe montre l'atelier au rideau baissé ; une demande préparée ou une démonstration dont
  le lien ne sert plus arrive sur la porte murée des pages introuvables.

## Limites

- Aucun texte public n'a changé. Dans « Ma fiche », « Bandeau : une de vos réalisations » devient « Modifier » et
  les trois tuiles (zone, assurance, délai) disparaissent : le mur les dit déjà.
- « Expérience » n'est affichée que si l'artisan l'a renseignée, au lieu d'un tiret.
- Titre de niveau 1, adresse, données structurées et règles d'indexation inchangés.
- Aucune migration, aucune dépendance.
