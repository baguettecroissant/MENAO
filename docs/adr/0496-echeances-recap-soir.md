# ADR 0496 — Échéances fournisseurs dans le récapitulatif du soir

Date : 16 décembre 2026 · Fonctionnalité : F-303 · Lot 115 D · Complète les ADR 0432
(récapitulatifs), 0186 (dépenses), 0466 (l'argent au patron seul) et 0495 (pièces « À vérifier »)

## Contexte

L'artisan note ses dépenses et leur échéance, mais rien ne lui rappelle une facture fournisseur à
payer : il doit ouvrir « Dépenses ». Le récapitulatif du soir (ADR 0432) est déjà lu chaque jour.
Maquette validée : lot 115, écran « Boîte » (notification du patron).

## Décisions de l'utilisateur (16/12/2026)

1. Les factures fournisseurs à payer entrent dans le récapitulatif du soir, **pour le patron
   seul** (ni chef d'équipe, ni ouvrier), sans notification à part.
2. Contenu : dépenses non payées dont l'échéance tombe dans les 7 jours (« À payer cette
   semaine ») et celles dont l'échéance est passée (« En retard ») : fournisseur, montant TTC,
   jour. Plus le nombre de pièces « À vérifier » s'il y en a.
3. Rien si rien n'est dû : le récapitulatif reste exactement celui d'avant.
4. Une pièce « À vérifier » n'est pas une dépense : elle est comptée, jamais listée.

## Choix faits en codant (à confirmer)

- **Une échéance seule ne déclenche pas de récapitulatif.** Les conditions d'envoi de l'ADR 0432
  ne changent pas : le soir, rien si le lendemain est vide. Conséquence : un patron sans
  rendez-vous ni chantier le lendemain n'est pas relancé ce soir-là, même avec une facture en
  retard. Voir les points ouverts.
- **Le dimanche**, le récapitulatif de la semaine remplace celui du soir : le patron y retrouve
  la même phrase (à la suite de l'aperçu, et dans l'e-mail). Ses conditions d'envoi ne changent
  pas non plus.
- **Fenêtre** : « à payer cette semaine » va du jour de l'envoi à 7 jours plus tard, bornes
  comprises ; « en retard » commence la veille. Une dépense à échéance le jour même n'est pas
  encore en retard (même règle que `expenseStatus`).
- **Jour cité** : « aujourd'hui », « demain », le jour de la semaine, ou la date entière
  (« mercredi 23 décembre ») à 7 jours, où le seul nom du jour prêterait à confusion.
- **Plafond** : 2 fournisseurs cités par groupe dans la notification, 5 dans l'e-mail, puis
  « et n autres ». Les en retard : la plus ancienne d'abord. Chaque dépense est une ligne (deux
  factures du même fournisseur ne sont pas additionnées).
- **Sans fournisseur** : le titre de la dépense.
- **Destination** inchangée : la notification et l'e-mail ouvrent l'agenda, comme avant (un seul
  lien par notification ; l'envoyer vers « Dépenses » aurait changé le récapitulatif existant).

## Technique

- `packages/core/src/recap-dues.ts` (autonome, chargé aussi par Deno) : `splitRecapDues` (tri),
  `readRecapDues` (lecture de la notification, jour de référence = veille de `data.jour`),
  `recapDuesSentence` (phrase), `recapEuros`, `recapDuesToday` (heure de Paris).
- Base, migration `20261226090000_echeances_recap_soir.sql` : `app.recap_dues(artisan, jour)`
  (fermée à tous les rôles clients) renvoie `echeances` (12 lignes au plus par groupe :
  `fournisseur`, `montant_cents`, `echeance`), `echeances_semaine`, `echeances_retard` (totaux)
  et `a_verifier` ; objet vide quand il n'y a rien. `app.enqueue_recaps` est complétée en place :
  ces clés rejoignent la notification quand le destinataire est le patron de l'entreprise, et
  seulement lui. Aucune table, aucune énumération, aucun changement de `packages/db`.
- Textes : `packages/emails/src/content.ts` (`recap_demain`, `recap_semaine`). Le soir, la phrase
  devient le corps de la notification (push, navigateur, centre de notifications) à la place du
  premier événement, comme sur la maquette ; dans l'e-mail, elle suit la journée et précède « En
  attente ». Sans échéance ni pièce, les textes sont identiques à ceux d'avant (testé).
- Tests : `packages/core/test/recap-dues.test.ts`, `packages/emails/test/emails.test.ts`,
  `supabase/tests/database/241_echeances_recap_soir.test.sql`.
- Données : le nom du fournisseur et le montant vont dans la notification du patron (sa donnée).
  Rien dans les journaux ni dans PostHog.

## Mise en ligne

- Migration à pousser : `20261226090000_echeances_recap_soir.sql` (après celles du lot C,
  `20261225080000` et `20261225090000`, dont elle dépend : `expense_pieces`).
- Fonction Edge à redéployer : `notify` (textes). Site et application : les textes du centre de
  notifications viennent de `packages/emails`, ils suivent le déploiement du site et le prochain
  build de l'application ; d'ici là, l'application affiche le récapitulatif d'avant (les clés en
  plus sont ignorées).

## Écarts avec la maquette

- Titre : la maquette écrit « Demain : 1 rendez-vous, 1 chantier », le récapitulatif en ligne
  écrit « Demain : 1 rendez-vous et 1 chantier ». Le texte existant est gardé (décision 3).
- Textes absents de la maquette : « aujourd'hui », « demain », la date entière à 7 jours,
  « et n autre(s) », « n pièce(s) à vérifier. », le point-virgule entre deux fournisseurs.

## Points ouverts

- Faut-il envoyer un récapitulatif le soir pour des échéances seules (au moins pour une facture
  en retard ou due le lendemain) ? Aujourd'hui non.
- Une dépense jamais indiquée « payée » reste « en retard » chaque soir, sans limite d'ancienneté.
  Faut-il un plafond (par exemple 60 jours) ou un réglage pour couper ces lignes ?
- Lien direct vers « Dépenses » depuis la notification : à voir si le rappel est peu suivi.
- Le chef d'équipe garde le nombre de retenues de garantie à réclamer (`retenues`, lot 114, sans
  montant) dans son récapitulatif : comportement antérieur, non modifié ici.
