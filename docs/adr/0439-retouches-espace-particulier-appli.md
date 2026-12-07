# ADR 0439 — Espace du particulier dans l'application : retouches après essai avec des données

Date : 6 décembre 2026 · Fonctionnalités : F-239, F-240 · Complète les ADR 0437 et 0438

## Contexte

Avec un compte encore vide, l'utilisateur ne voyait pas les écrans du particulier « en vrai ». Des
aperçus avec des données fictives ont fait ressortir onze défauts : avis introuvable, prochain
rendez-vous affiché nulle part, trois cartes de chantier différentes, boutons hors de propos dans
« Mes artisans », demandes peu lisibles, signalement sous chaque message, dates numériques, etc.
L'utilisateur a demandé de tout corriger directement (« ok corrige tout directement »).

## Décision

- **Une seule carte de chantier** : celle de l'accueil (`ClientChantierCard`, photo, titre sur la
  photo, jauge en quatre étapes) sert aussi dans l'onglet « Chantiers ». L'ancienne carte à cinq
  étapes disparaît. La fiche du chantier reprend la même jauge en quatre étapes, à la place de la
  frise à pastilles vertes, et perd son titre de barre « Chantier ».
- **Prochain rendez-vous** : nouvelle règle `upcomingIntervention` dans `@menao/core`. Elle garde la
  prochaine intervention du stade du chantier ; à défaut, elle prend le rendez-vous ou le démarrage
  à venir le plus proche, même chantier commencé. Rien pour un chantier terminé. La carte affiche
  la chose à faire (avec son icône) puis ce rendez-vous. Dans la fiche, quand une action occupe la
  carte « Prochaine étape », le rendez-vous reste en ligne sous le titre.
- **Avis** : l'accueil montre jusqu'à trois choses à faire, puis un lien « Voir N autres choses à
  faire » vers l'onglet « Chantiers ». Un chantier terminé sans avis propose « Noter {artisan} »,
  dans l'onglet comme dans « Mes artisans ».
- **Mes artisans** : « Redemander un devis » seulement une fois le chantier terminé, sinon « Voir
  le chantier ». La note n'apparaît qu'après la clôture. L'invitation reprend la carte en dégradé
  de l'accueil.
- **Rendez-vous à choisir** : un seul bloc (`SlotProposals`) pour l'accueil et l'onglet, avec le
  nom du projet. Une demande acceptée rappelle qu'il reste un créneau à choisir.
- **Demandes en attente** : le sujet en titre, le métier sur la ligne de la ville, le délai en
  jours au-delà de 24 h (« Réponse attendue d'ici 2 jours »), le téléphone au format
  « 06 12 34 56 78 ».
- **Messages** : « Signaler ce message » s'ouvre d'un appui long sur une bulle reçue (et par une
  action VoiceOver), au lieu d'un lien sous chaque bulle. Dans la liste, les dates se lisent comme
  dans une messagerie : l'heure, « Hier », « ven. », puis « 20 nov. ».
- **Mon compte** : le lavis bleu défile avec la page ; le bouton de retour est blanc et opaque,
  avec une ombre.
- **Divers** :
  - le sous-titre des onglets passe sous le titre, et la cloche reste alignée avec lui ;
  - « Documents » perd la pastille du type, que le titre donne déjà ;
  - les titres ne se coupent plus après un trait d'union (« chauffe‑eau ») ;
  - « Documents liés » a le même titre que « Argent du chantier » ;
  - la maison de « Mon logement » passe au-dessus du dégradé sur le web.

## Conséquences

- L'onglet « Chantiers » lit les mêmes données que l'accueil (`loadClientHome`) : choses à faire,
  avis, codes des métiers, créneaux. Aucune requête nouvelle sur la base, aucune migration.
- Le nom affiché au-dessus de ses propres bulles venait des fausses données de l'aperçu :
  `chantier_messages` ne renvoie pas d'auteur pour ses propres messages. Rien n'est changé là.
- TODO(legal) : vérifier qu'un signalement ouvert par un appui long reste « facile d'accès »
  (DSA, article 16). Sinon, remettre un lien visible.

## Complément du 7 décembre 2026

- **Fonds en dégradé** (`LinearFill`, `HeroFill`) : sur iOS, un `Svg` en « 100 % » gardait la taille
  de son premier affichage quand la carte grandissait ensuite. Le dégradé ne couvrait plus qu'un
  rectangle dans le haut des cartes « à faire » et de l'invitation. Le fond mesure désormais son
  cadre (`onLayout`) et se dessine à cette taille. Défaut reproduit puis corrigé dans le simulateur
  iOS.
- **Rendez-vous à choisir** : le bloc se confondait avec les chantiers en cours. Carte bleutée cerclée
  de bleu, icône calendrier pleine, créneaux en boutons pleine largeur avec une horloge.
