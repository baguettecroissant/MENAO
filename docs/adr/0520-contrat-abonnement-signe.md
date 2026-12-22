# 0520 — Contrat d'abonnement lu et signé avant l'IBAN (F-337)

Date : 22/12/2026

## Contexte

L'artisan acceptait les conditions de vente par une case, puis donnait son IBAN (ADR 0519). Le contrat
d'adhésion prévoit une signature, un engagement accepté à part et le prix de chaque année.

## Décision (maquette du lot 125, écran « contrat »)

- **Trois étapes** : formule et paiement, contrat, coordonnées bancaires.
- **Le texte vit en base** (`subscription_contract_templates`), pas dans ce dépôt public. Une seule
  version active ; en changer ne demande aucune mise en ligne. Les données de la base de
  développement contiennent un texte fictif.
- **Repères** `[[…]]` remplis avec la formule, les prix, les dates et l'entreprise
  (`packages/documents/subscription-contract`). Un repère inconnu bloque le contrat. La page et le PDF
  utilisent le même texte.
- **Conditions figées** dans `subscription_contracts` à la préparation. Si le prix de la formule
  change avant la signature ou avant l'IBAN, l'artisan repart de sa formule.
- **Deux cases**, jamais cochées d'avance : engagement (texte gardé avec sa date), contrat et annexes.
- **Signature DocuSeal** avec un code reçu par e-mail. Le PDF signé et la preuve sont copiés dans le
  dépôt privé `subscription-contracts`. Webhook idempotent ; au retour, la page vérifie aussi l'état.
- **Pas d'IBAN sans contrat signé** : `billing-checkout` lit la formule, le rythme, le moyen et le
  code dans le contrat, plus rien dans le navigateur. La preuve n'est plus dans
  `subscription_term_acceptances`, mais dans le contrat.
- **Paiement d'avance** : 1 mois offert (11 mensualités) au lieu de 2. **Prix de la 2e année** affiché
  sur chaque formule.

## Reste à faire

- Remplacer le texte provisoire par le contrat définitif (nouvelle version, sans mise en ligne).
- Appliquer automatiquement le prix de la 2e année ; compteur des 500 premiers pour le paiement
  d'avance ; Ultimate d'avance en deux prélèvements.
- L'écran reste fermé tant que `PAYMENTS_OPEN` est faux (ADR 0387).
