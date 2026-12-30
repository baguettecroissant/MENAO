# ADR 0641 — Inscription sur grand écran et case d'engagement courte (F-480)

- Statut : accepté (30/12/2026)
- Fonctionnalité : F-480

## Décision

- **Plus de `zoom` dans l'inscription.** Au-delà de 1 920 px, la page était agrandie par `zoom` ; Safari
  n'y compte pas les largeurs comme Chrome, et le contenu n'occupait que les deux tiers de la fiche.
  L'agrandissement passe par la taille de base du texte (`html:has(.ob-page)`), et la fiche est remplie
  d'un bord à l'autre du 13 au 27 pouces. Les pièces à déposer se rangent à deux ou trois de front.
- **La case d'engagement ne garde que sa première phrase.** Le contrat (article 3.4 et tarifs) exige
  qu'elle récapitule la formule, les prix des deux années, la durée et le renouvellement : la case est
  donc posée dans le même encadré que « L'essentiel de votre contrat », qui les donne ligne par ligne.
  Ne jamais les séparer.
- **La preuve reste complète.** `engagement_texte` garde tout l'encadré, puis la phrase cochée.
  `subscription-contract` est donc publiée avec le site.

Remplace le point « Case d'engagement courte » de l'ADR 0634.
