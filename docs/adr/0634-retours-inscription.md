# ADR 0634 — Retours sur l'inscription : engagement court, date au clavier, image du métier (F-471)

- Statut : accepté (29/12/2026)
- Fonctionnalité : F-471

## Décision

- **Case d'engagement courte.** Le contrat (article 3.4 et tarifs) exige qu'elle rappelle la formule,
  le prix des deux années, la durée et le renouvellement : tout y est, en deux phrases. Le même texte
  est gardé comme preuve ; `subscription-contract` est donc publiée avec le site.
- **Date de naissance au clavier**, sans calendrier : les barres se mettent seules (`typedBirthDate`).
- **Challenge du trimestre retiré** de la charte affichée. Aucune règle ne change : même version signée.
- **Image de son métier** : cinq images par métier (`public/images/metiers/choix`), au choix. L'image
  est copiée dans l'espace de l'artisan par `process-upload` (`trade_image`), sous un nom qui commence
  par `illustration-`. Tous les écrans la reconnaissent à ce nom et la marquent « Image
  d'illustration », sans colonne ni migration.
- **L'aperçu dit vrai** : il montrait d'office l'image du métier alors que la fiche publique n'affiche
  que les initiales. L'image n'apparaît plus que si l'artisan l'a choisie (remplace ce point de
  l'ADR 0352).
