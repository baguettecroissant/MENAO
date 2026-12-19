# 0511 — Fiche artisan, « Mes artisans » et recherche du conseiller (F-325)

Date : 19/12/2026 · Statut : accepté (maquette « Espace commercial — fiche artisan et recherche »
validée le 19/12/2026)

## Contexte

Le conseiller voyait ses primes et la liste « Mes inscrits », mais aucune fiche de ses artisans :
la liste n'était pas cliquable (`my_commercial_signups` ne renvoie pas d'identifiant). Pour
retrouver un artisan vu le matin ou inscrit il y a deux mois, il n'avait que la recherche des
prospects de Terrain, qui ignore ses artisans, ses inscriptions préparées et ses comptes rendus.

## Décision

- **« Mes artisans »** (`/commercial/artisans`, `commercial_my_artisans()`) : les artisans
  rattachés au conseiller (`commercial_attributions`), filtres À suivre / En essai / Abonnés /
  Tous, « À suivre de près » d'abord. L'attention vient de la base
  (`app.commercial_artisan_attention`), dans cet ordre : inscription pas finie, dossier en
  vérification, validé mais une étape d'activation manque (`activation_missing_steps`), paiement en
  retard, fin d'essai dans 14 jours, aucune connexion depuis 21 jours. Un masquage décidé par
  MENAO (comptes de démonstration) ne compte pas comme « invisible » : l'artisan n'y peut rien.
- **Fiche** (`/commercial/artisans/[id]`, `commercial_artisan(id)`) : null pour un artisan qui
  n'est pas rattaché au conseiller. État, appel, SMS, fiche publique (ou fiche prospect),
  « Le bon moment pour l'appeler » (`artisanCallTip` dans `packages/core`), activité, parcours,
  primes, historique (comptes rendus, visites, alertes, inscription), notes et entreprise.
- **Activité en repères seulement**, demandé par le commanditaire (« pas trop rentrer dans les
  détails chiffrés ») et par prudence : demandes reçues aucune / quelques / régulières (30 jours,
  seuil 3), réponses à jour / en attente, devis ce mois-ci / avant / jamais, jour de la dernière
  connexion. Ni clients, ni montants, ni contenu des demandes, ni nombre exact : le conseiller n'a
  pas à connaître le chiffre d'affaires de l'artisan.
- **Recherche** (`/commercial/recherche`, `commercial_search(q)`, action serveur avec 250 ms de
  délai de frappe) : une case pour mes artisans, mes inscriptions préparées, mes prospects suivis
  (notes et comptes rendus compris, l'extrait trouvé est montré), mes contacts chauds et la base
  des entreprises (libres ou suivies par un collègue, sans les « ne plus contacter »). Texte replié
  (`app.search_fold` : casse, accents, apostrophes, tirets), fautes tolérées par `pg_trgm`
  (`word_similarity`, seuil 0,5, index de trigrammes sur le nom des prospects), numéros sans +33 ni
  0, SIRET par préfixe. Loupe sur l'accueil et dans Terrain.
- **« Vus récemment » et dernières recherches** gardés dans le navigateur (localStorage, 8 fiches
  et 5 recherches) : rien n'est envoyé ni journalisé.
- `pg_trgm` est ajoutée au schéma `extensions` ; c'est la première recherche floue de la base.

## Conséquences

- Les trois fonctions lèvent 42501 hors d'un conseiller actif ; tests pgTAP
  `257_fiche_artisan_recherche` (droits, rattachement, repères, fautes, accents, téléphone,
  comptes rendus, base).
- Le mode démonstration de l'espace commercial répond aux trois fonctions avec des artisans
  fictifs.
- « Mes inscrits » mène à « Mes artisans » ; la liste reste telle quelle (elle montre aussi les
  inscriptions sans dossier).
