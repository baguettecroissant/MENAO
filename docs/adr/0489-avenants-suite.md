# ADR 0489 — Suite de l'avenant : acompte, situations, avoir de trop-perçu, export (F-296, lot 112 F2)

Date : 15/12/2026 · Statut : accepté

## Contexte

Le lot 112 F1 (ADR 0488) a introduit l'avenant au devis signé, toujours « ajouté au solde ». Il
restait quatre manques : un gros avenant ne pouvait pas demander d'acompte, les factures de
situation ignoraient les avenants, une moins-value plus grande que le reste à facturer était
refusée, et l'export comptable ne disait pas d'où venaient les montants. La maquette « Lot 112 F2 »
(planches P112F2Acompte, P112F2Situations, P112F2Avoir, P112F2Regles) a été validée le 15/12/2026
avec cinq décisions :

1. acompte d'avenant libre de 1 à 99 %, proposé au pourcentage d'acompte du devis, toutes formules ;
2. situations : une partie par avenant signé, moins-values déduites en entier à la situation suivante ;
3. trop-perçu : avoir émis automatiquement à la signature, remboursement fait par l'artisan, rappel
   dans Argent ;
4. remboursement par carte via Stripe quand la facture a été payée par carte ;
5. export : colonne « Avenant » dans `factures.csv` et nouveau fichier `avenants.csv`.

## Décision

- **Acompte d'avenant** : `quote_amendments.payment_mode` (`solde` par défaut, `acompte`) et
  `deposit_percent` (1 à 99). Jamais d'acompte si le total TTC de l'avenant est ≤ 0 (repasse en
  `solde` à l'envoi). À la signature, un paiement `acompte_avenant` (nouvelle valeur de
  `payment_kind` et `invoice_kind`, `payments.amendment_id`) est créé en attente, montant au centime
  inférieur (`amendmentPayment`). Il se paie par carte (`deposit-checkout` avec `amendmentId`, charge
  directe sur le compte de l'artisan, sans `application_fee`, règle 12) ou par règlement noté. Sa
  facture porte la TVA de l'avenant au prorata. Il ne déclenche aucune transition du chantier. Le
  solde déduit l'acompte comme les autres paiements. Pas de paiement par lien client (aucun paiement
  par jeton n'existe aujourd'hui).
- **Situations** : `situationAmounts` (`@menao/core`) reçoit les avenants signés ; chaque avenant qui
  ajoute du travail est une partie à part (clé `avenant:<uuid>`, avancement jamais en baisse), sans
  la remise du devis ; ses lignes en moins sont déduites en entier dès la situation qui suit sa
  signature ; l'acompte d'un avenant est repris au prorata de sa partie. Sans avenant, les montants
  sont strictement ceux d'avant. Le calcul SQL de `artisan_issue_situation` suit les mêmes règles et
  fige les parties d'avenant dans le document de la situation. Situations : Premium et Ultimate.
- **Trop-perçu** : le refus « moins-value > reste à facturer » de F1 est supprimé. À la signature,
  si le reste à facturer devient négatif, la base émet une seule fois un ou plusieurs avoirs `AV-…`
  (motif « Trop-perçu après l'avenant n° X »), imputés sur les factures du devis de la plus récente à
  la plus ancienne, TVA au prorata de l'avenant. `app.quote_balance` compte ces avoirs comme de
  l'argent rendu : le reste à facturer revient à 0, jamais en dessous.
- **Remboursement** : sur l'avoir, `refund_status` (`a_rembourser`, `rembourse`), `refunded_on`,
  `refund_method`, `stripe_refunds` (plusieurs paiements possibles). Par carte : nouvelle fonction
  Edge `refund-create` → `artisan_start_refund` (patron, plan de remboursement sur les paiements par
  carte du chantier) → remboursements Stripe sur le compte connecté (clé d'idempotence par avoir et
  paiement) → `record_refund` (service, idempotent). Sinon `artisan_record_refund` (virement, chèque,
  espèces, carte hors MENAO). Les avoirs à rembourser apparaissent dans Argent (`a_rembourser`) et le
  client voit ce qui lui est dû puis « Remboursé ».
- **Export comptable** : colonne « Avenant » et `avenants.csv` (pour information : ce ne sont pas des
  pièces comptables) ; rien ne change pour un chantier sans avenant.
- Les migrations sont en deux fichiers : `20261220080000` (valeurs d'enum seules, à valider avant
  usage) puis `20261220090000`.

## Conséquences

- L'artisan peut demander un acompte sur un gros avenant et facturer ses situations avec les
  avenants, sans calcul à la main ; un retrait de travaux déjà facturés produit les bonnes pièces.
- MENAO ne détient jamais l'argent : l'acompte et le remboursement passent par le compte Stripe de
  l'artisan.
- Limites connues : pas de notification quand l'acompte d'avenant est payé ; les relances d'impayés
  sont groupées par tranche (plusieurs acomptes d'avenant partagent une série) ; l'encaissé du mois
  ne baisse pas après un remboursement ; un chantier dont le reste tombe à 0 après un trop-perçu ne
  passe pas par `solde_paye` (manque déjà présent).
- TODO(legal) à faire relire : mentions et TVA de l'avoir de trop-perçu, délai de remboursement,
  acompte d'avenant signé hors établissement (avertissement des 7 jours, sans blocage, comme le
  devis), présentation d'une situation avec avenants, mentions de la facture d'acompte d'avenant.
