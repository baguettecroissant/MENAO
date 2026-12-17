# ADR 0499 — Réglages de devis en trois blocs, aperçu fidèle, modèles de document (F-307)

Date : 17/12/2026 · Statut : accepté · Remplace l'organisation en onglets de l'ADR 0434 (lot 95) ;
complète les ADR 0038 (logo sur les documents), 0433 (brouillon automatique), 0480 (relances) et
0498 (relances dans l'appli)

## Contexte

« Mes réglages de devis » avait trois onglets aux noms techniques (Brouillon automatique,
Chiffrage, Présentation) et l'échéancier par défaut était rangé ailleurs (Argent › Réglages ›
Échéancier, `/pro/paiements`). L'aperçu imitait le devis en page web : textes à la taille de
l'écran, pas de format A4, d'où l'impression de « gros caractères ». Un seul habillage existait
pour les documents. Maquette du lot 116 validée avec ses huit décisions le 17/12/2026.

## Décisions

1. **L'échéancier se règle dans « Mes conditions »**. L'entrée « Échéancier » quitte Argent ›
   Réglages (restent Devis et Comptable) ; `/pro/paiements` redirige vers
   `/pro/devis/reglages?bloc=conditions`. Les mêmes RPC qu'avant (`set_payment_defaults`).
2. **Trois blocs sur une page** : Mes prix (prix et coût de l'heure, coefficient des fournitures,
   alerte de marge, brouillon automatique, lignes ajoutées à chaque brouillon), Mes conditions (TVA
   proposée, validité, échéancier, relances), Mon document (modèle, couleur, logo, note). Chaque
   bloc montre un résumé d'une ligne ; sur ordinateur il se déplie, sur téléphone il s'ouvre en
   écran à part (retour « Réglages de devis »).
3. **Pas de mode simple ou avancé** : de bonnes valeurs par défaut, et les réglages rares sous
   « Plus d'options » (coût de l'heure, alerte de marge, texte de la relance).
4. **Aperçu fidèle** : la page est dessinée par le même code que le PDF. `drawQuote` (documents)
   dessine sur un `PDFDocument` ; `previewQuote` lui passe un document enregistreur qui note chaque
   tracé (texte, rectangle, trait, image) avec ses vraies polices, et le site le rend en SVG (l'appli
   avec react-native-svg). Mêmes positions, mêmes tailles, mêmes sauts de page. « Agrandir » montre
   la page à 100 %, « PDF » produit dans le navigateur le vrai PDF de l'exemple (lignes et client
   fictifs, émetteur = la vraie entreprise, logo compris). pdf-lib n'est chargé qu'à l'affichage.
5. **Trois modèles** : Classique (défaut, identique au PDF d'avant : octet pour octet sur les 34 PDF
   des tests), Moderne (bandeau de couleur, tableau marqué), Compact (plus de lignes par page).
   Seul l'habillage change : mentions, ordre et montants identiques.
6. **Six couleurs, pas de couleur libre** : Bleu MENAO `#4869f6`, Marine `#1e3a8a`, Vert sapin
   `#0f766e`, Terracotta `#b4532a`, Anthracite `#374151`, Bordeaux `#9f1239` (contraste ≥ 4,5 sur
   blanc, vérifié par test).
7. **Même habillage pour tous les documents** : devis, factures, acomptes, avoirs et avenants.
   Le style est figé avec l'émetteur : `app.document_style(artisan_id)` ajoute `doc_style` à
   `app.quote_live_document` (figé dans `quotes.document` à l'envoi) et à `app.issuer_snapshot`
   (factures libres, avoirs, avenants). Un document déjà envoyé garde son habillage.
8. **Enregistrement automatique** à chaque changement (choix tout de suite, saisie après une courte
   pause, ce qui attend part en quittant l'écran), état « Enregistré » ; plus de bouton
   « Enregistrer ». Une saisie incomplète n'est pas envoyée.

## Base

`artisan_pricing_settings.document_template` (`classique` | `moderne` | `compact`, défaut
`classique`) et `document_color` (six clés, défaut `bleu`), avec contraintes. Même RLS que la table
(l'entreprise du patron ou du chef d'équipe). Le site lit ces deux colonnes à part, pour que les
autres réglages se chargent même sur une base pas encore à jour. Test pgTAP 245.

## Appli native

Même écran en trois blocs (`pro-reglages-devis`), mêmes RPC, enregistrement automatique, aperçu
plein écran (react-native-svg) avec le choix du modèle. L'ancien écran des relances redirige vers
« Mes conditions ». Pas de build tant que l'utilisateur ne le demande pas.

## Conséquences

- Les relances avant la fin de validité partent 3 jours avant (comportement existant, texte
  aligné ; la maquette disait 2 jours).
- Les anciens composants (onglets, aperçu HTML `QuotePaper` du réglage, formulaire d'échéancier)
  restent dans le dépôt ; `QuotePaper` sert encore à la page publique du devis.
