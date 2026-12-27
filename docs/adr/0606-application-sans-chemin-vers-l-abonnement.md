# ADR 0606 : dans l'application, aucun chemin vers l'achat d'un abonnement (F-442)

- Statut : accepté
- Date : 2026-12-27

## Contexte

L'abonnement de l'artisan se paie sur le web seulement (CLAUDE.md règle 10). L'application n'a ni
bouton ni lien d'achat, mais trois passages pouvaient encore y mener, ce qu'Apple refuse :

- l'assistante (F-422) et l'ancien assistant (F-86) disaient où choisir une formule et recharger des
  minutes ; l'ancien lisait aussi les prix publiés du site ;
- les conditions, la confidentialité, les garanties et les métiers s'ouvraient avec le menu et le pied
  de page du site, donc avec « Formules » ;
- trois phrases nommaient les formules à prendre ou « votre espace web ».

## Décision

- **Assistantes** : le guide a deux versions de la rubrique « Formule ». Une demande venue de
  l'application (`fromApplication`, d'après l'en-tête que `supabase-js` envoie déjà) reçoit celle qui
  ne dit ni prix, ni où acheter, et renvoie vers « Aide et support ». L'ancien assistant n'y reçoit
  plus les contenus du site. Les versions déjà installées sont couvertes, sans mise à jour.
- **Pages du site** : l'application ouvre ses pages avec `?appli=1` (`sitePage`). Un script posé avant
  le premier affichage marque l'onglet ; le menu, le pied de page et les liens vers `/pro` y sont
  masqués, page après page. Les pages restent statiques et en cache (règle 13).
- **Phrases** : « … pas compris dans votre formule », sans nommer une autre formule ni dire où
  l'acheter. La pastille « Premium » de l'éditeur de devis disparaît.

## Conséquences

- Le banc d'essai de l'assistante a quatre cas de plus, posés comme depuis l'application.
- Un lien `?appli=1` ouvert dans un navigateur ordinaire masque aussi le menu, pour cet onglet
  seulement ; l'adresse canonique des pages ne change pas.
- Une page du site à ouvrir depuis l'application passe par `sitePage`, jamais par `env.siteUrl`.
