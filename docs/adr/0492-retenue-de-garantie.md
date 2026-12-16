# ADR 0492 — Retenue de garantie (F-299, lot 114)

Date : 16/12/2026 · Statut : accepté

## Contexte

Sur les chantiers importants, le client garde souvent une part du prix (5 % au plus) jusqu'à un an
après la réception, pour couvrir les réserves. Rien ne la décrivait dans MENAO : l'artisan la
soustrayait à la main, la facture et « l'argent du chantier » (ADR 0490) la comptaient comme un
impayé et les relances (lot 113) la réclamaient trop tôt. Il oubliait ensuite de la récupérer.

## Décision

1. **Option du devis**, éteinte par défaut, toutes formules, site et appli :
   `quotes.retention_mode` (`retenue` | `caution`) et `retention_percent` (1 à 5, proposé à 5),
   posés par `artisan_set_quote_retention` sur le brouillon (patron seulement), recopiés par la
   révision et le renouvellement, figés dans le document envoyé (`document.quote.retention`).
   Le devis montre la tranche de réception nette et la ligne « Retenue de garantie · un an après la
   réception » ; une caution n'est qu'une mention (rien n'est retenu).
2. **Retenue sur les situations et le solde, jamais sur les acomptes.** Calcul en base, au moment
   de l'émission (déclencheur `invoices_retention`, centimes entiers) : cumul = taux × travaux TTC
   facturés à date (avenants signés compris, avoirs déduits), chaque facture retient la différence
   avec le cumul précédent ; le solde complète pour atteindre **exactement** taux × total TTC du
   marché. Même règle dans `packages/core/src/retention.ts` (tests, aperçus). La facture garde son
   total TTC (la retenue n'est qu'un report de paiement) : `invoices.retention_cents` et
   `document.invoice.retention` portent la retenue, le PDF ajoute « Retenue de garantie » puis
   « Net à payer » et la mention cumulée (situation) ou totale avec la date de libération (solde).
3. **La retenue est une somme à part, jamais un impayé.** `app.quote_balance` (reste à facturer) en
   tient compte, `app.balance_due_cents` donne le solde net ; `money_open_items`,
   `chantier_due_items`, `chantier_money_summary_of` (clé `retention`), le lien et les e-mails
   demandent les situations et le solde nets. Une table `chantier_retentions` (une ligne par
   chantier, créée à la première retenue ; RLS : équipe de l'artisan, particulier du chantier,
   équipe MENAO ; aucune écriture directe) suit la réception, la réclamation, les alertes et la
   réserve. `app.chantier_retention_of` calcule l'état : `en_cours`, `a_venir`, `liberable`,
   `reclamee`, `bloquee`, `payee`.
4. **Échéance = réception + 1 an** : date du PV signé, sinon date saisie par l'artisan
   (`artisan_set_retention_reception`, refusée s'il y a un PV signé ou dans le futur). Alertes au
   patron (et copie sans montant à l'équipe) 30 jours avant et le jour J, une fois chacune, rien si
   payée ou bloquée (`app.send_retention_alerts`, tâche `menao-retenues-garantie` chaque jour à
   6 h 15 UTC ; notification `retenue_echeance`, e-mail, récapitulatif du soir). Carte « Retenues de
   garantie » dans Argent (site et appli).
5. **« Réclamer »** (patron, à l'échéance) : `artisan_claim_retention` ; le client du carnet reçoit
   l'e-mail du lot 113 avec le lien pour payer, le particulier une notification `paiement_relance`.
   Ensuite seulement la retenue entre dans « À encaisser », dans la somme due du lien et dans les
   relances J+7/15/30. **Payée sans nouvelle facture** : `payment_kind` gagne `retenue` (carte par
   `link-checkout` et `stripe-webhook` → `record_payment`, virement annoncé confirmé, règlement noté
   par `artisan_record_settlement`), toujours sur le compte de l'artisan, sans commission (règle 12).
6. **Réserve du client** : « Signaler une réserve » depuis le lien (`client_report_retention_reserve`)
   ou l'espace du particulier (`particulier_report_retention_reserve`), 3 à 1 000 caractères. La
   retenue est bloquée (rien à payer, ni relance ni alerte), le patron est prévenu
   (`retenue_reserve`). « Réserve levée » (`artisan_lift_retention_reserve`) prévient le client et
   rend la retenue due ; « Répondre » mène à la conversation du chantier.
7. **Export comptable** : colonne « Retenue de garantie » ajoutée en dernière position, après
   « Avenant », pour que les colonnes existantes gardent leur place dans les imports du comptable.
   La facture garde son total TTC : le comptable doit voir à part la part non encaissable avant un
   an pour lettrer le net encaissé et suivre la créance de retenue.

## Conséquences

- Migrations `20261223080000_types_retenue_garantie` (valeurs d'énumération seules, pour qu'elles
  soient utilisables dans la suivante) et `20261223090000_retenue_garantie` ; test pgTAP 238.
- Fonctions Edge à redéployer : `link-checkout`, `stripe-webhook`, `notify`, `voice-assistant`
  (textes de `packages/emails`), `generate-pdf`, `signature-create`, `accountant-export`
  (`packages/documents`).
- Les devis et factures déjà émis gardent leur document : pas de retenue rétroactive.
- Limites : la ligne de suivi n'existe qu'après une première retenue ; un particulier avec compte
  n'a pas d'écran pour payer la retenue par carte (il reçoit la relance, l'artisan peut noter le
  règlement) ; « Réclamer » n'apparaît qu'à l'échéance (la base refuse avant).

## TODO(legal)

- Retenue avec un particulier : champ de la loi n° 71-584 du 16 juillet 1971 (marchés de travaux
  privés), plafond de 5 % et caution bancaire de substitution.
- Mentions à porter sur le devis et la facture (retenue, net à payer, caution).
- Forme et délai de la réserve ou de l'opposition motivée du client, effet sur la libération.
- Délai de paiement de la retenue une fois libérée, intérêts éventuels.
