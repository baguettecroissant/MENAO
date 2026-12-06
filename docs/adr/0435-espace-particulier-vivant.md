# ADR 0435 — Espace du particulier « vivant » : accueil, Mon logement, Mes artisans

Date : 6 décembre 2026 · Fonctionnalité : F-237 · Lot 96 · Complète les ADR 0256, 0417 et 0198

## Contexte

L'espace du particulier était jugé « fade » à côté de la concurrence : un accueil sans
personnalité, des listes grises, rien pour revenir entre deux chantiers. Maquettes du lot 96
validées le 6 décembre 2026 (« ok validé, code-le ») : P96Accueil, P96Chantiers, P96Messages,
P96Artisans, P96Plus et P96Mobile. Consigne : un dessin de maison au trait (pas de Clara en 3D,
pas de personnage), des animations discrètes, aucune recommandation payante au particulier.

## Décision

- **Accueil en deux états.** Nouveau particulier : bandeau bleu « Bonjour {prénom} » avec la
  date, saisie directe (texte, photo, « Urgent », micro, « Trouver mon artisan ») reprise du
  formulaire de demande (`NeedForm`, variante `hero`), pastilles de métier, « Comment ça se
  passe » en 3 étapes, « Idées de travaux pour {mois} » (12 idées de saison dans `@menao/core`,
  `seasonIdeas`), carte « Mon logement » (N sur 4) et « Vos garanties ». Avec des chantiers :
  carte jaune « à faire », 4 chiffres qui montent à l'ouverture (`CountUp`, 0,6 s, rien si
  l'utilisateur réduit les animations), filtres En cours / Demandes / Terminés et recherche,
  cartes de chantier avec grande photo, pastille du métier, statut et jauge Devis / Signé /
  Travaux / Réception (`clientChantierGauge`), demandes en attente avec les avatars.
- **Couleur par métier** (`@menao/ui-tokens`, `TRADE_COLORS`) : texte foncé sur fond doux,
  contraste AA vérifié par les tests. Reprise dans les cartes, les conversations, Mes documents
  et Mes artisans. Une couleur par rubrique du menu (`CLIENT_NAV_COLORS`).
- **Mon logement** : nouvelle table `client_logements` (résidence principale et, au besoin,
  secondaire ; une de chaque par compte), RLS au propriétaire, lecture par l'équipe, rien pour
  les artisans. À chaque nouvelle demande, un déclencheur copie le logement dans
  `projects.logement` **sans l'adresse** (`app.logement_snapshot` : le logement du même code
  postal d'abord, sinon la résidence principale). La copie est figée : modifier son logement ne
  change pas les demandes passées. L'artisan la lit dans `artisan_request_detail` (bloc « Son
  logement » des détails du chantier). L'adresse exacte reste réservée au rendez-vous fixé
  (décision C de l'ADR 0014). Avancement « N sur 4 » calculé par `logementProgress`.
- **Mes artisans** : un artisan par ligne (chantier le plus récent, chantiers annulés ou devis
  refusés exclus, `clientArtisans`), « Redemander un devis » (demande directe, ADR 0198),
  « Écrire », et la carte d'invitation d'un artisan.
- **Messages** : pastille du métier sur chaque conversation, bouton « Voir le chantier », et le
  devis du chantier glissé dans le fil à sa date d'envoi (« Lire et signer » ou « Voir le
  devis ») : ce n'est pas un message en base, seulement une carte à l'affichage.
- **Mes documents** : filtres Tous / Devis / Factures / PV avec leur nombre, pastille du métier
  par chantier, badge « Signé ».
- **Aide et support** (`/mon-espace/aide`) : recherche dans la FAQ, « Poser ma question à
  l'assistant » (le brouillon préparé ouvre « Démarrer un chantier »), « Écrire à l'équipe ».
  Pas de délai de réponse promis autre que celui de la FAQ.
- **Application MENAO** (`/mon-espace/application`) : QR code à la marque et liens des stores
  (texte « bientôt » tant qu'ils ne sont pas configurés).
- **Menu et barre du haut** : icônes dans des pastilles colorées, badge « Nouveau » sur les
  rubriques ajoutées (effacé une fois la rubrique ouverte, mémoire du navigateur) ; Aide et
  Application en bas du menu. Recherche « Décrivez votre besoin de travaux… » qui ouvre
  « Démarrer un chantier » avec le texte, et bouton « Démarrer un chantier » toujours visible.
- **Application** : mêmes règles (`@menao/core`, `@menao/ui-tokens`), sans lien d'achat
  (règle 10). Onglets Accueil, Messages, Documents, Artisans, Compte (l'ancien onglet Chantiers
  et la loupe restent des routes cachées) ; Mon logement s'ouvre par-dessus les onglets, une
  rubrique à la fois ; la cloche des notifications reste en haut de l'accueil.
- Toute la logique (jauge, avancement, idées, regroupement des artisans) est dans
  `@menao/core` ; les écrans ne font qu'afficher (règle 4). Navigation sans serveur conservée
  (ADR 0417) : nouvelles vues `artisans`, `logement`, `aide` et `application`.

## Conséquences

- Pas de note en étoiles sur les cartes de chantier ni de favoris : aucune donnée fiable pour
  l'instant ; les étoiles de « Mes artisans » viennent du score d'avis existant.
- Le logement aide l'artisan à chiffrer sans exposer l'adresse ; un client sans logement
  renseigné voit simplement « À compléter ».
- Les anciens textes de l'accueil restent utilisés ailleurs (fiche chantier) ; les nouveaux sont
  dans `fr.clientSpace`.
