# ADR 0625 — Suivi des entreprises visible par l'équipe, et conseiller d'essai

- Statut : accepté
- Date : 29 décembre 2026
- F-462. Complète l'ADR 0206 (suivi des prospects) et l'ADR 0207 (zones), et change un point de l'ADR 0206 : un prospect suivi par un collègue n'est plus signalé « sans plus de détails ».

## Contexte
- Cinq conseillers se partagent le 06. La zone n'est qu'un filtre : chacun peut inscrire un artisan ailleurs. Il ne faut pas que cinq personnes démarchent la même entreprise.
- Pour la formation, un compte montre l'espace rempli avec de vraies entreprises et des artisans fictifs.

## Décision
- **L'équipe voit l'étape et le prénom** du conseiller qui suit une entreprise (« Démo faite · Camille E. »), dans la liste et en tête de la fiche. Le téléphone, les notes et la prochaine action restent à celui qui suit.
- **« Mes prospects » par étape** : quatre cases avec leur nombre (`commercial_follow_counts`), et les filtres `a_contacter`, `rdv_pris`, `demo_faite`, `pas_interesse`.
- **Conseiller d'essai** (`commercials.compte_essai`) : ses suivis sont invisibles pour les autres et s'effacent dès qu'un vrai conseiller prend l'entreprise ; il ne reçoit pas les contacts chauds d'un secteur ; il n'apparaît pas au classement ; son rythme compte ses artisans d'essai, exclus partout ailleurs (ADR 0392).

## Conséquences
- Migrations `20270201140000` et `20270201150000`, essais pgTAP 107 et 294.
- Le suivi reste exclusif : pour reprendre une entreprise, on s'arrange avec le collègue ou l'équipe la transfère.
