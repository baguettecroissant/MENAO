# ADR 0619 : au téléphone, l'assistant au milieu de la barre

- **Statut** : acceptée
- **Date** : 29 décembre 2026
- **Fonctionnalité** : F-456 (suite de F-454, ADR 0616 et 0617, et de F-459, ADR 0623)

## Contexte

Au téléphone, l'espace artisan avait deux menus : le bouton ☰ d'une barre du haut et la barre du bas. Le
portrait de l'assistant était en haut, le « + » en bas : deux boutons pour demander quelque chose.
L'agenda, ouvert plusieurs fois par jour, était rangé derrière ☰.

## Décision

**Quatre rubriques et l'assistant.** Accueil, Agenda, Chantiers, Argent ; au centre, la personne choisie
(ADR 0623) et son petit « + ». La toucher ouvre « Que voulez-vous faire ? » : lui parler d'abord, puis
tout ce qui s'ajoute. Le chef d'équipe a Demandes à la place d'Argent, l'ouvrier Messages. Tant que
l'assistant n'est pas là, le « + » reste seul.

**Plus de barre du haut.** Les messages, la cloche et le rond du compte sont posés à côté du titre, sur
les pages de rubrique (`isTopPage`), comme chez le particulier (ADR 0622). Le rond ouvre le reste : la
plaque de l'entreprise, Appels, Ma vitrine, Mon entreprise, le compte, l'aide. Un point bleu y signale
ce qui attend.

**Un chantier commence par une demande.** Les nouvelles sont en tête de Chantiers, « Toutes les
demandes » en bas ; leur nombre est sur l'icône de Chantiers. Une recherche ou un filtre les cache.

Le site fait de même sous 1 024 px ; sur ordinateur, rien ne change. Les espaces de l'équipe et des
conseillers gardent leurs menus.

## Conséquences

- `barItems` (site) et `proTabs` (application) décident seuls des rubriques de la barre.
- Une page de rubrique ajoutée à l'espace artisan s'inscrit dans `PRO_TOP_PAGES` ; une fiche ou un
  formulaire garde son retour et n'y va pas.
