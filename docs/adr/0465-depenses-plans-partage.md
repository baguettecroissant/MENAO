# ADR 0465 — Dépenses, assistant, logement, documents, plans et partage (F-269, lot 8b du test de A à Z)

Date : 09/12/2026 · Statut : accepté

## Contexte

Les deux passes du test de A à Z ont relevé, hors suivi du chantier (lot 8a) : une dépense lue sur
un ticket payé par carte qui reste « à payer », « à classer » et d'origine « manuelle » ; un
sélecteur de chantiers illisible ; un assistant de l'espace artisan aveugle sur l'agenda ; un
« Mon logement » sans travaux ni garanties ; des factures sans émetteur dans « Mes documents » ;
une attestation décennale introuvable pour le client ; un chat des plans qui ne nourrit pas le
DPGF, avec des prix différents ; un partage qui mène à une page introuvable sans le dire, une carte
de visite à un seul métier ouverte sur le verso, des textes de parrainage différents (points 88,
89, 91, 92, 113, 115, 124 à 126, 128, 130, 131, 134, 135 et P2-6, P2-33 à P2-35, P2-54 à P2-56,
P2-59, P2-60, P2-69).

## Décisions

1. **Dépense lue sur une pièce.** La lecture (`read-expense`) relève si la pièce est déjà réglée
   (`paye` : CB, espèces, chèque, « acquitté »…) ; `normalizeExpenseReading` coche alors « Déjà
   payée » à la date de la pièce, et `expensePrefillValues` (@menao/core) remplit le formulaire du
   site comme de l'appli. Le formulaire envoie l'origine (`expenseFormOrigin`) : nouvelle valeur
   d'enum `lecture_ia` (migration séparée), posée par `artisan_save_expense` à la création, jamais
   rétrogradée à la modification ; « facture_electronique » ne vient jamais du formulaire.
2. **Chantier d'une dépense.** Une nouvelle dépense propose d'office le chantier demandé, sinon le
   chantier du jour (`artisanDay(…).focus`, comme l'accueil et le « + »), sinon « À classer »
   (`defaultExpenseChantier`). Les chantiers proposés portent un titre court, le client (prénom et
   initiale) et la ville (`shortChantierTitle`, `expenseChantierLabel`).
3. **Assistant de l'espace artisan.** `artisan-assistant` lit, avec la session de l'artisan (RLS :
   un ouvrier n'a que ses chantiers), l'agenda d'aujourd'hui et des six jours suivants : visites,
   jours de travaux (« jour 2 sur 3 »), démarrages, créneaux bloqués répétés, absences, avec le
   client et l'adresse (`assistantAgendaBlock`, fichier autonome du cœur, importé par Deno). La
   consigne l'autorise à les citer ; le guide dit que l'agenda de l'appli s'ouvre par le bouton +
   (« Mon agenda »), sans onglet. L'assistant existait déjà dans l'appli (« Aide et support »).
   Données personnelles envoyées au fournisseur sous contrat, rien de conservé (règle 11).
4. **« Mon logement ».** Section « Travaux réalisés » (site et appli) : chantiers réceptionnés,
   artisan, adresse du chantier (qui peut différer de celle du logement) et garanties encore en
   cours, calculées par `warranties` comme dans le dossier (`homeWorks`) ; aucun nouveau calcul,
   le TODO(legal) des garanties reste.
5. **« Mes documents ».** Chaque chantier affiche l'artisan qui a émis ses documents, comme dans
   l'appli : les numéros se répètent d'un artisan à l'autre.
6. **Attestation décennale.** `chantier_decennale_attestation` renvoie au client d'un chantier qui
   a reçu un devis l'attestation décennale vérifiée de l'artisan (celle qui couvre la réception,
   sinon la plus récente) ; une politique de stockage lui ouvre ce seul fichier de l'espace privé
   « artisan-documents » (`app.client_can_read_decennale`), par URL signée d'une minute refaite à
   chaque ouverture (route du site, `decennaleAttestationUrl` dans l'appli). « Voir l'attestation »
   s'affiche dans la carte des garanties. TODO(legal) : obligation de joindre l'attestation au
   devis et à la facture (art. L243-2 du Code des assurances) à faire confirmer.
7. **Facture de solde** (P2-56) : elle reprend déjà chaque facture d'acompte déduite ; TODO(legal)
   ajouté sur l'intitulé et la ventilation de la TVA d'une facture finale.
8. **Plans et DPGF.** Une réponse chiffrée de « Demander à MENAO » s'ajoute au DPGF : les lignes du
   métré choisies, relues en base et converties par packages/core (`plan-chat-dpgf.ts`), deviennent
   des ouvrages du relevé d'origine « calcul », rangés dans un lot de l'appel d'offres
   (`artisan_add_plan_chat_works`, une seule fois par réponse) ; le DPGF existant est recalculé en
   gardant les prix saisis par l'artisan. Chat et DPGF tirent leurs prix de la même source
   (`artisan_price_history`) avec le même classement (`rankTenderPrices`). « Tout est vérifié » ne
   s'affiche que si aucun point n'est à vérifier, aucune pièce à compléter et aucun poste sans
   quantité (`planCheckState`). L'export Excel porte le nom de l'entreprise et les totaux HT, TVA
   et TTC calculés comme le site ; depuis les plans, la colonne « Quantité du DPGF » laisse place à
   une note. « Lire les plans » montre l'attente dès le clic (dépôt des fichiers hors de la
   transition du formulaire) ; « Demander à MENAO » a un écran de chargement.
9. **Partage et carte de visite.** L'espace pro lit `masque_public` dans `pro_space_context` : une
   fiche retirée du site public par l'équipe n'est plus annoncée « visible » ; l'écran Partager et
   les cartes à imprimer préviennent que le QR code et le lien mènent à une page introuvable et
   proposent d'écrire à l'équipe, seule à pouvoir la remettre (le masquage des comptes de
   démonstration ne change pas). La carte porte tous les métiers de l'entreprise (`cardTrades`,
   « +N » au-delà d'une ligne) ; celle de l'appli s'ouvre sur le recto. Les textes du parrainage ont
   une seule source (`REFERRAL_TEXTS`), sans lien vers les formules dans l'appli (règle 10).

## Non retenu

- P2-6 : la vignette « N » de la fiche de démonstration est une photo de réalisation déposée sur
  staging (première par `sort_order`), aucun code n'est en cause : à retirer dans « Réalisations ».
- Onglet « Partager » sous la bulle d'Expo : développement seulement (comme l'ADR 0460).
- Rapprochement automatique de l'adresse du logement et de celle du chantier (P2-55) : l'adresse
  du chantier est affichée, sans fusion des deux.

## Conséquences

- Après fusion : pousser les migrations 20261210140000, 20261210140100, 20261210140200,
  20261210145000 et 20261210149000 ; déployer `read-expense`, `artisan-assistant`, `plan-chat` et
  `tender-sheet`.
