# ADR 0491 — Payer depuis le lien, sans compte (F-298, lot 113)

Date : 15/12/2026 · Statut : accepté

## Contexte

Le client du carnet de l'artisan (ADR 0480) reçoit et signe son devis par un lien personnel, sans
compte. Ensuite, rien : la page disait « l'artisan vous indiquera comment le régler », aucune
relance ne portait de lien et les situations, acomptes d'avenant ou soldes ne pouvaient se payer
qu'avec un compte particulier. Le virement, très courant, n'était suivi nulle part.

## Décision

1. **Le lien du devis devient « son chantier »** une fois signé : « À payer maintenant » (la somme
   due la plus ancienne : acompte, démarrage, acompte d'avenant, situation, solde), le paiement par
   carte, le virement et « Les paiements du chantier » (`chantierPayments`, ADR 0490). La somme et
   son montant sont toujours choisis et calculés par la base (`app.chantier_due_items`, tiré de
   `app.money_open_items` ; `public.client_link_payment(jeton)`), jamais par la page.
2. **Paiement par carte par le jeton : nouvelle Edge Function `link-checkout`**, distincte de
   `deposit-checkout`. Elle n'a ni session ni `auth.uid()` : le jeton est le seul droit, vérifié par
   `public.client_start_link_payment` (clé serveur seulement), avec sa propre limite de débit (par
   empreinte du jeton) et ses propres retours (`/devis/<jeton>/merci`). Garder `deposit-checkout`
   intact évite de mélanger deux modèles d'autorisation dans une même fonction. Stripe Checkout sur
   le compte connecté de l'artisan, **sans `application_fee`** (règle 12), clé d'idempotence par
   paiement préparé ; une session déjà ouverte est expirée avant d'en ouvrir une autre. Paiements
   fermés (launch.ts, ADR 0387) : pas de bouton carte sur le site, refus dans la fonction (sauf
   compte de démonstration), le virement reste.
3. **Situation payée par carte : table `invoice_payments`** plutôt qu'une nouvelle valeur de
   `payment_kind`. La facture de situation existe déjà ; ajouter une ligne dans `payments` l'aurait
   comptée deux fois (encaissé, reste au solde, factures automatiques). Le webhook
   (`menao_kind = situation`, `menao_invoice_id`) appelle `record_invoice_payment` : facture
   marquée payée (`payment_method = 'stripe'`), notification `situation_payee`, reçu au client ;
   idempotent (`deja_paye`), montant vérifié (`incoherent`). Les autres sommes suivent le chemin
   existant (`payments`, `record_payment`). Un règlement noté pendant un paiement par carte ouvert
   depuis moins de 24 h est refusé.
4. **IBAN facultatif** du responsable, dans une table à part `artisan_bank_details` (la table
   `artisans` est lisible par toute l'équipe) : saisi dans Mon entreprise (site et appli), vérifié
   (format et clé modulo 97, `@menao/validation` et `app.iban_valid`), affiché en entier sur le lien
   avec la référence (numéro de la facture de situation, sinon du devis signé) et **figé sur les
   factures à régler** à leur émission (`document.invoice.iban`, ligne « Règlement par virement »).
   Sans IBAN : « Réglez <entreprise> comme convenu avec lui ».
5. **« J'ai fait le virement » n'enregistre jamais de paiement** : une annonce par somme due
   (`transfer_notices`, unique tant qu'elle est « annonce »), notification `virement_annonce` à
   l'artisan (copie au chef d'équipe sans montant). Dans Argent : « Je l'ai reçu » (règlement noté
   par virement, ou facture de situation marquée payée) ou « Pas encore » (annonce close, la relance
   reprend). Pendant l'annonce, la relance automatique de cette somme est suspendue et la relance à
   la main refusée avec la raison. Un paiement par carte ferme l'annonce.
6. **Relances et factures du carnet par e-mail avec « Payer »** (`devis_client`, moments `facture`,
   `relance_paiement`, `recu`) : le bouton ouvre le lien (nouveau jeton, comme les autres e-mails du
   carnet) ; le reçu mène à la facture acquittée (`/devis/<jeton>/factures/<id>/pdf`,
   `client_invoice_document`).
7. **Après paiement** : page « Paiement reçu. Merci <prénom>. » (`client_link_receipt`, adresse
   e-mail masquée), facture acquittée et « Créer mon accès » proposé discrètement.

## Sécurité

Le jeton n'ouvre que son chantier (`app.link_chantier_id`). Les fonctions anonymes ne renvoient
que l'entreprise, l'IBAN, la référence, la somme due et le reçu de leur propre paiement ; aucune
table nouvelle n'est lisible par `anon`. RLS sur les trois tables, tests pgTAP
`237_paiement_lien.test.sql`. Ni jeton ni donnée personnelle dans les journaux.

## Limites

- Pas de SMS aux clients du carnet : les notifications du carnet sont des e-mails (contrainte en
  base) et un lien de 64 caractères ne tient pas dans un SMS sans raccourcisseur.
- Les situations ne sont pas relancées automatiquement (inchangé) ; l'e-mail de la facture porte
  le lien pour payer.
- L'espace et l'appli du particulier n'ont pas d'écran de paiement unique : les fonctions
  `particulier_pay_view` et `particulier_announce_transfer` sont prêtes, sans écran pour l'instant.
- « Créer mon accès » mène à l'inscription sans pré-remplir l'adresse (aucun mécanisme existant).

## TODO(legal)

- IBAN de l'artisan affiché en entier sur un lien personnel, et imprimé sur les factures.
- Mentions du reçu de paiement et de la facture « acquittée ».
- Contenu et fréquence des relances envoyées au client au nom de l'artisan.
