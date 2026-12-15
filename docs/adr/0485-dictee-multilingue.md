# ADR 0485 — Dictée multilingue du devis (F-292, lot 112 E)

Date : 15/12/2026 · Statut : accepté

## Contexte

Une partie des équipes du bâtiment parle d'abord portugais, espagnol ou italien. Vertuoza met en
avant une dictée de devis « dans plus de 50 langues ». La dictée de MENAO (F-19, ADR 0019) forçait
la transcription en français (`language: "fr"`), appliquait les lignes directement dans
l'éditeur, ne savait pas retirer une ligne et laissait à 0 € tout prix non dicté.

La maquette du lot 112 (dictée multilingue, puis avenant dicté) a été validée le 15/12/2026 avec
cinq décisions : toutes les formules ; sept langues au départ ; signature obligatoire de tout
avenant ; avenant ajouté au solde par défaut ; chef d'équipe en brouillon. Ce lot E ne couvre que
la dictée ; l'avenant (lot F) la réutilisera.

## Décision

- **Langue** : réglage de l'entreprise `artisan_pricing_settings.dictation_language` (null =
  automatique, par défaut ; sinon fr, pt, es, it, en, de, nl, les langues que Voxtral reconnaît
  bien). Écrit par `artisan_set_dictation_language` (patron ou chef d'équipe, comme les autres
  réglages du devis), lu par l'entreprise seule (RLS existante). Roumain, polonais, turc et arabe
  viendront après un essai.
- **Transcription** : `transcribe` reçoit `context: "devis"` et la langue ; sans langue, la
  reconnaissance est automatique. Les autres dictées (demande du particulier) restent en
  français.
- **Lignes** : `quote-from-voice` accepte une dictée dans n'importe quelle langue et rend
  toujours des lignes en français, avec la langue reconnue (`langue`, code ISO) et la traduction
  française de la dictée (`traduction`, null si elle est en français). Il sait retirer une ligne
  du devis (`retirer`).
- **Prix repris** : pour une nouvelle ligne sans prix dicté, le modèle choisit une référence de
  l'entreprise (bibliothèque ou anciens devis, `loadReferences` déplacé dans
  `_shared/references.ts` et partagé avec le brouillon de devis) sans en voir le prix ;
  `@menao/core` pose le prix, le coût et l'ouvrage. Jamais la bibliothèque MENAO, jamais un prix
  inventé : sinon la ligne reste « à compléter ».
- **Vérification** : sur le site et l'appli, les changements arrivent cochés, étiquetés (Nouveau,
  Modifié, Retiré, prix de vos ouvrages / de vos devis / à compléter), avec la phrase d'origine
  et sa traduction ; rien n'entre au devis sans « Appliquer ».
- **Confidentialité** (règle 11) : le son n'est pas conservé ; noms du client du carnet retirés
  avant l'envoi au modèle, comme ceux du particulier ; journal limité aux métriques.

## Conséquences

- Le devis, son PDF et les messages au client restent en français (TODO(legal) dans la maquette :
  une traduction pour le client ne remplacerait pas l'original).
- La dictée en français garde le même comportement ; un artisan peut fixer « Français » pour
  retrouver la transcription forcée.
- Après fusion : migration `20261218090000_dictee_langue` sur staging, redéployer
  `transcribe`, `quote-from-voice` et `quote-draft` (module de références partagé).
