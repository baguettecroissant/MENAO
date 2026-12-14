# ADR 0482 — Facture libre et avoir (lot 111 C2a, F-287)

Date : 15/12/2026 · Statut : acceptée

## Contexte

La maquette du lot 111 prévoit trois pièces de plus pour la chaîne devis → facture : l'avoir, la
facture libre (petit travail sans devis) et les factures de situation. Le lot C2 est découpé :
C2a = facture libre + avoir (ici), C2b = situations (ensuite). Jusqu'ici une facture naissait
seulement d'un paiement d'étape, et rien ne permettait de corriger une facture émise.

## Décision

- Nouveau type `invoice_kind` (`acompte`, `demarrage`, `solde`, `libre`, `avoir`) pour
  `invoices.kind` ; `payment_kind` reste celui des paiements. `payment_id`, `quote_id` et
  `chantier_id` deviennent facultatifs ; la contrainte `invoices_forme` fixe la forme de chaque type.
- **Facture libre** (`artisan_issue_free_invoice`, patron seulement, idempotente) : un client du
  carnet (ADR 0480), un objet et des lignes ; montants recalculés en base (`app.quote_line_total`,
  TVA par taux, mêmes taux et franchise que le devis). Soit déjà réglée (moyen, date, référence,
  comme un règlement noté, ADR 0481), soit à régler avant une échéance (30 jours par défaut, au plus
  un an). Même série de numéros `FAC-` que les autres factures, émetteur figé à l'émission.
- `artisan_settle_invoice` note le règlement d'une facture libre à régler ; le PDF « acquitté » est
  refait à part (`…-acquittee.pdf`), l'original reste conservé.
- **Avoir** (`artisan_issue_credit_note`, patron seulement, idempotent) : sur toute facture sauf un
  avoir, pour tout le reste (défaut) ou une partie, avec un motif obligatoire. Série à part
  `AV-AAAA-NNNN` (`credit_note_number_counters`). Montants stockés positifs, négatifs dans l'export
  comptable et la synthèse (« Avoirs émis »). TVA d'un avoir partiel au prorata du TTC de la facture
  d'origine ; avoir total = tout le reste exactement. Plafond : jamais plus que le reste de la facture.
- **Avoir sur un chantier** : il réduit le reste dû (`app.quote_balance` = total − paiements −
  avoirs) et figure comme déduction sur la facture de solde. Tant que le chantier n'est pas clos,
  le reste dû ne peut pas tomber à zéro (le solde passe toujours par une facture) ; après la
  clôture, l'avoir reste possible et le remboursement est à la charge de l'entreprise.
- « À encaisser » (`app.money_open_items`) : les factures libres à régler y figurent (reste après
  avoirs), dans une liste à part pour l'écran (`openInvoices`), sans relance automatique ni
  manuelle ; `app.send_auto_payment_reminders` les ignore. L'encaissé du mois compte les factures
  libres réglées ; les avoirs ne comptent pas dans le nombre de factures.
- Écrans : site (liste des factures : bouton « Facture libre », menu « … » par facture, pastilles
  « À régler » et « annulée par avoir » ; « À encaisser ») et appli (écran `pro-facture-libre`,
  feuille d'actions sur une facture, « À encaisser »).

## Reporté

- Relances (manuelles et automatiques) des factures libres.
- Enregistrement d'un remboursement, et avoir automatique après un remboursement Stripe.
- Factures de situation (C2b).

## Points juridiques

TODO(legal) : mentions exactes d'un avoir (référence à la facture d'origine, motif), délai et
pénalités de retard d'une facture libre entre professionnels (indemnité de 40 €) et envers un
particulier, conservation des PDF régénérés après règlement. Repris dans les questions à l'avocate.
