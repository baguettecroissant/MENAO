# ADR 0479 — Éditeur de devis « élite » (F-284, lot 111 A)

Date : 14/12/2026 · Statut : accepté

## Contexte
Pour rivaliser avec les logiciels de devis du bâtiment, l'éditeur devait gérer ce qu'un artisan
attend : des parties avec sous-totaux, une remise, des options, des lignes faciles à ranger, une
unité libre, une note propre au devis, l'enregistrement automatique, et la reprise d'un ancien
devis ou d'un modèle. Rien de l'existant ne devait changer pour un devis simple.

## Décision
- **Parties** : `quote_lines.section` (texte libre, 80 caractères). Les lignes consécutives d'une
  même partie forment un bloc avec titre et sous-total (`quoteSections`, `packages/core`) ; un
  devis sans partie s'affiche comme avant.
- **Options** : `quote_lines.is_option`. Montrées au client entre parenthèses, hors du total, de
  l'acompte, de l'échéancier et de la marge ; mention « Les lignes en option ne sont pas comprises
  dans le total. » sur le document. La facture de solde les ignore.
- **Remise** : en pourcentage (`discount_percent_bp`) ou en euros (`discount_amount_cents`),
  jamais les deux (contrainte + `artisan_set_quote_terms`). `refresh_quote_totals` la répartit
  entre les taux de TVA au prorata des bases HT, le plus gros taux recevant l'arrondi ; le montant
  est figé dans `discount_ht_cents` à l'envoi. Même calcul dans `quoteTotals` (core), testé des
  deux côtés.
- **Unité libre** : `quote_lines.unit_label` (20 caractères) affichée à la place de l'unité.
- **Note du devis** : `quotes.note`, imprimée avant la note des réglages.
- **Document** : les nouvelles clés de `quote_live_document` n'apparaissent que si elles ont une
  valeur, pour que les devis existants gardent exactement le même document.
- **Modèles** : table `quote_templates` (RLS : lecture par le patron seulement, écritures par
  RPC). Reprise d’un ancien devis envoyé (12 derniers) ou d’un modèle dans l’éditeur web.
- **Oublis possibles** : `forgottenLines` compare le devis aux devis envoyés qui lui ressemblent
  et propose les lignes présentes dans la plupart d'entre eux (rien n'est ajouté sans un geste).
- **Enregistrement automatique** une seconde après la dernière modification, et « Annuler » sur
  les 20 derniers gestes (web). L'appli native enregistre aussi automatiquement ; parties,
  options, unité libre, remise et note y sont modifiables.

## Conséquences
Les révisions et renouvellements copient parties, options, remise, note et coûts. Les devis
dictés ou rédigés par l'IA rangent leurs lignes en parties quand le brouillon les groupait.
Les lots B (devis pour son propre client), C (règlements hors Stripe) et D suivent.
