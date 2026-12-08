# ADR 0453 — Espace commercial, lot B : allégé et modernisé (lot 106)

- Statut : accepté le 08/12/2026 (maquette du lot 106 validée, « lance le lot B »).
- Fonctionnalité : F-256. Suit l'ADR 0452 (lot A).

## Contexte

Le check-up de l'espace commercial (ADR 0451) avait relevé des écrans trop chargés : un accueil à
huit blocs (coach, alertes, contacts chauds, défi, relances, astuce…), une page Gains qui mêlait
l'argent, le rythme de la semaine, le classement et le secteur, une page Outils avec des tuiles
d'équipe vides, deux feuilles distinctes pour le QR code et le lien.

## Décision

1. **Accueil** : la date et « Bonjour », une carte sombre « Ma semaine » (validés, objectif,
   gains du mois et à venir), l'annonce non lue, puis **une seule liste « À faire »** dans l'ordre
   (l'argent d'abord, puis les actions du coach, les alertes d'artisans en ligne avec leur
   bouton, « Bien démarrer x sur 14 » avec la prochaine étape) ; enfin « Aujourd'hui » : la
   tournée en cours, les rendez-vous du jour, ceux pris par Manon, « Préparer une tournée » et
   « Une objection ? ». Contacts chauds, défi et astuce quittent l'accueil (ils restent dans
   Outils quand ils ont un contenu).
2. **Gains** ne parle que d'argent : gagné ce mois, à venir, payé dans l'année, les étapes du
   mois, « Relevés et factures », « Mes primes » (barème) et leur détail repliable, le secteur
   replié. Le graphique de six mois et le tableau des primes par mois disparaissent.
3. **Ma semaine** (`/commercial/semaine`, onglet Accueil) réunit le rythme (anneau, semaine par
   semaine, objectif commun, classement) et le bilan du lundi avec ses conseils.
4. **Outils** : « Montrer l'appli » en grand, puis objection, entraînement, guide, « Cartes et
   mémo » ; les tuiles d'équipe n'apparaissent que si elles ont un contenu ; « Moi » affiche
   l'état de « Bien démarrer » et de « Ma facturation ».
5. **Inscrire** : une seule feuille « Mon QR code et mon lien » (QR, code, lien, Copier,
   WhatsApp, SMS, cartes à imprimer) ; « Préparées » seulement s'il y en a ; « Mes inscrits ».
6. Composants retirés : `next-action`, `home-hero`, `home-todo-cards`, la liste d'alertes de
   l'accueil (la relance s'ouvre depuis la ligne « À faire »).

## Conséquences

- Aucune migration ; le site seulement (Cloudflare sur accord).
- La ligne « visites / inscrits / validés » de la semaine en cours, dessinée sur la maquette,
  n'est pas ajoutée : ces chiffres n'existent que pour la semaine passée (bilan du lundi).
- La démo reçoit un rythme fictif (`commercial_pace`), qui manquait.
