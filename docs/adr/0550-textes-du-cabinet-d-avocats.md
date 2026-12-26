# 0550 — Textes du cabinet d'avocats en ligne et contrat définitif (F-380)

Date : 26/12/2026

## Contexte

Le cabinet a remis la version finale des textes : contrat d'abonnement et ses annexes, conditions
d'utilisation des professionnels, politique de confidentialité des professionnels, politique de
confidentialité des particuliers, conditions d'utilisation et conditions de vente des particuliers.
Jusqu'ici, le site affichait des textes provisoires (ADR 0377) et le contrat un texte provisoire
(ADR 0520).

## Décision

- **Deux publics, deux jeux de textes.** `/cgu-professionnels` et `/confidentialite-professionnels`
  sont créées ; `/confidentialite` reçoit le texte des particuliers.
- **Texte repris mot pour mot** (`apps/web/src/content/legal`), à l'orthographe et aux espaces
  insécables près. Ces fichiers sont produits à partir des originaux : ils ne se retouchent pas à la
  main.
- **Plus de conditions de vente artisans** : le contrat signé les remplace. `/cgv-artisans` renvoie vers
  `/cgu-professionnels`, parce que l'application déjà publiée ouvre encore cette adresse.
- **Une seule case à l'inscription d'un artisan** : ses conditions d'utilisation et sa politique de
  confidentialité. La base continue de recevoir les trois documents attendus
  (`ARTISAN_LEGAL_VERSIONS`) ; `cgv_artisan` y désigne les conditions des professionnels. Aucune
  migration.
- **Contrat** : nouvelle version `2026-12-26` dans `subscription_contract_templates`, qui n'est plus
  provisoire. Le texte reste hors de ce dépôt. Un contrat déjà signé garde sa version.
- **Conditions d'utilisation des particuliers : pas encore.** Le cabinet précise que ces conditions ne
  peuvent pas être publiées avant l'adhésion à un médiateur de la consommation. `/cgu` garde donc son
  texte et son tampon « Version provisoire ». Les textes définitifs sont prêts, il n'y manque que les
  coordonnées du médiateur. Les demandes des particuliers sont fermées d'ici là (ADR 0387).
- Le tampon « Version provisoire » disparaît des autres pages légales.

### Trouvé en rejouant l'inscription entière avec le nouveau contrat

- **Une attestation refusée disparaissait sans un mot.** Champ oublié (« Couverture géographique » quand
  l'IA ne la lit pas) : l'écran rangeait les champs, donc l'erreur, et perdait le fichier. Le document et
  la saisie restent maintenant en place (`upload-form.tsx`, `lib/keep-input.ts`), et l'écran va droit au
  premier champ à corriger (`lib/first-error.ts`), aussi à la création du compte, aux métiers, à
  l'entreprise et à la préparation du compte d'encaissement.
- **L'étape « Formule » une fois l'IBAN donné** ne montre plus que l'abonnement et la suite : agents,
  rappels, minutes et factures restent dans « Mon entreprise ».
- L'essai gratuit est annoncé partout de la même façon : au lancement de MENAO, ou à la mise en ligne de
  la fiche si elle vient après.

## Reste à faire

- Adhérer à un médiateur, puis publier les conditions d'utilisation et de vente des particuliers et
  changer `LEGAL_DOCUMENT_VERSIONS.cgu`.
- Numéro de TVA et téléphone dans les mentions légales.
- Ce que les textes prévoient et que le produit ne fait pas encore : case de vérification avant l'envoi
  d'un devis, paiement annuel Ultimate en deux prélèvements, mois de parrainage cumulés, prix de la
  deuxième année appliqué seul.
