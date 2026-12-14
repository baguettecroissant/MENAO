# ADR 0481 — Règlements notés hors MENAO et réception notée (lot 111 C1, F-286)

Date : 15/12/2026 · Statut : acceptée

## Contexte

Les artisans encaissent encore beaucoup de chèques, de virements et d'espèces. Jusqu'ici, seul un
paiement par carte (Stripe Connect) faisait avancer le chantier, émettait la facture et soldait
l'échéancier : un acompte reçu par chèque restait « à encaisser » et les relances partaient à tort.
Les chantiers du carnet (« Mon client », ADR 0480) n'avaient en plus aucun moyen d'atteindre la
réception, faute de compte client pour signer le PV.

## Décision

- Un règlement noté est une ligne de `payments` comme les autres : `status = 'paye'`, `method`
  (`virement`, `cheque`, `especes`, `carte_hors_menao`), `reference` facultative, `recorded_by`,
  sans compte ni session Stripe (contrainte `payments_moyen`). Il compte donc partout sans code à
  part : solde (`app.quote_balance`), « À encaisser », chiffres du mois, relances, factures, export.
- `artisan_record_settlement()` (patron seulement) : étape due selon l'état du chantier (acompte à
  `devis_signe`, démarrage pendant les travaux, solde à la réception), montant de l'échéancier
  calculé en base, jamais saisi. Idempotente sur l'identifiant créé par l'écran.
- Pas de double encaissement : refus si la même étape est déjà payée ou si un paiement par carte est
  en cours ; si le client a ouvert le paiement par carte il y a moins de 24 h, on refuse aussi ; une
  session plus ancienne est annulée.
- La facture est émise par `app.create_payment_invoice` comme après la carte ; son document garde
  le moyen et la référence, repris par le PDF (« payée par chèque ») et l'export CSV.
- Transitions habituelles (`acompte_paye`, `demarrage_paye`, `solde_paye`) via
  `transition_chantier()`, journalisées avec le moyen.
- `artisan_record_reception()` : pour les seuls chantiers du carnet, l'entreprise note la réception
  (avec ou sans réserves) puis la levée. Les chantiers MENAO gardent le PV signé par le client.
- Écrans : « J'ai reçu le règlement » dans « À encaisser » et sur la fiche du chantier, site et
  appli ; « Noter la réception » sur les chantiers du carnet.

## Reporté

Photo du chèque, envoi de la facture par e-mail au client du carnet, paiements partiels d'une étape
(C2 traitera avoir, situations et facture libre).

## Points juridiques

- TODO(legal) : plafond des paiements en espèces entre professionnel et particulier (avertissement
  au-delà de 1 000 €, sans blocage) ; mention du moyen de paiement sur la facture acquittée.
- TODO(legal) : réception notée par l'entreprise seule (art. 1792-6 du Code civil, réception
  contradictoire) : valeur à confirmer par l'avocat, la date notée ne remplace pas un PV signé.
