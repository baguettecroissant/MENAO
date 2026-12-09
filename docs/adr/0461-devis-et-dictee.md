# ADR 0461 — Devis et dictée (F-265, lot 4 du test de A à Z)

Date : 09/12/2026 · Statut : accepté

## Contexte

Les deux passes du test de A à Z ont relevé, sur le devis, une dictée qui ajoute des doublons au
lieu de modifier une ligne (points 34, 35, 53), un brouillon automatique de lot qui chiffre aussi les
autres métiers du chantier (P2-19, P2-20), des ouvrages de la bibliothèque à 0 % chez une
entreprise à la TVA (43, P2-21, P2-22), un coût d'ouvrage qui ne rejoint pas la ligne déjà au devis
(45), et plusieurs écarts d'affichage (36, 37, 39, 47, 48, 49, P2-14, P2-18, P2-24, P2-25, P2-26).

## Décisions

1. **La dictée connaît le devis** : `quote-from-voice` reçoit les lignes déjà au devis (50 au plus,
   désignation, quantité, unité, prix), numérotées pour le modèle. Une ligne dictée peut en
   remplacer une (`remplace`) : « Passer à 11,4 m² » change la quantité de la ligne, un doublon de
   sens remplace la ligne existante. Prix et taux de la ligne restent s'ils ne sont pas dictés
   (`applyVoiceLines`, core) ; la ligne modifiée repasse « À vérifier », à sa place. La consigne
   interdit « à préciser à la visite » (la dictée vient après la visite).
2. **Suppression d'une ligne** : « Annuler » sur le site, confirmation dans l'application.
3. **« Tout valider »** sur les lignes « À vérifier », avec ce qui bloque l'envoi (seule une ligne à
   0 € le bloque) et ce que veut dire « Coût inconnu ». Une ligne « À chiffrer » à 0 € n'est pas
   validée d'un coup.
4. **Brouillon d'un lot = son métier** (`draftLotScope`, core) : pour un chantier à plusieurs
   métiers (ADR 0167), le modèle sait quel métier chiffrer et lesquels sont demandés à part ; les
   ouvrages MENAO des autres lots ne lui sont pas proposés, même si l'artisan fait aussi ces métiers.
5. **Titre du chantier d'un lot** (`app.chantier_title`) : « Plaquiste : cloisons et doublages,
   faux plafonds », au lieu du résumé de tout le chantier. Les lots dont le devis n'est pas parti et
   dont le titre n'a pas été changé sont renommés par la migration.
6. **TVA des ouvrages** : un ouvrage ajouté au devis (bibliothèque ou ancien devis) prend la TVA du
   devis. Pour une entreprise à la TVA, les ouvrages repris d'anciens devis ne sont plus à 0 % : taux
   proposé par ses réglages, sinon 20 % (remplissage et correction des ouvrages en place). Rien ne
   change pour une entreprise en franchise. TODO(legal) : taux retenu à faire confirmer.
7. **Coût à jour** : une ligne reprise d'un ouvrage garde son lien avec l'ouvrage même sans coût
   (`artisan_save_quote_costs`) ; à l'ouverture de l'éditeur, le coût actuel de l'ouvrage est repris
   et enregistré (`refreshLineCosts`, core).
8. **Affichage** : logo sur l'aperçu de l'application ; jauge de marge dont le libellé suit son
   échelle ; résumé du chantier non répété sous son titre à l'envoi (`chantierRecapSummary`) ;
   légende des tranches qui suit la part saisie ; adresse du rendez-vous sans code postal et ville
   en double (`addressWithPlace`) ; « Prochaine étape » de la fiche chantier de l'application qui mène
   au brouillon prêt (« Relire le brouillon ») ; « Poser une question à … » sur le devis reçu par le
   particulier, vers la conversation du chantier.

## Non retenu

- Points 22 et 41 (adresse reprise de « Mon logement ») : l'ADR 0435 garde l'adresse du logement
  hors des demandes ; la reprendre (d'office à la fixation du rendez-vous, ou par un bouton du
  particulier) est une décision à prendre.
- Points 44 et 46 (prix des fournitures MENAO, ouvrages de climatisation) : aucune source de prix
  datée dans le dépôt ; aucun prix n'est inventé.
- Point 49 : la confirmation existe (bandeau « Devis envoyé » sur le site, notice et moment de
  réussite dans l'application) ; non reproduit à la lecture du code.
- P2-23 : réglages d'envoi du devis sur ordinateur (décidé).

## Conséquences

- Migration `20261210100000_devis_et_dictee.sql` et test pgTAP 208.
- Après fusion : `db push`, puis `functions deploy quote-from-voice quote-draft` sur staging.
