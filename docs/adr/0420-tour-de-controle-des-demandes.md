# ADR 0420 — Tour de contrôle des demandes

- Statut : accepté le 02/12/2026 (« code le compteur et la priorité au moins servi », « une tour de
  contrôle dans notre admin »). Suite de l'objectif de demandes par artisan (ADR 0282).
- Fonctionnalité : F-221.

## Contexte

Les 2 mois offerts décident de tout : un artisan qui n'a presque rien reçu arrête avant son
premier paiement. L'objectif est que chaque artisan en essai reçoive son objectif de demandes
(4 par mois par défaut). La publicité est le seul levier qui donne un résultat dans la semaine,
mais elle remplit le total, pas chaque artisan : il faut savoir où il manque des demandes, y
diriger le budget, et que les demandes aillent d'abord à ceux qui en ont le moins reçu.

## Décision

1. **La case : un métier dans un secteur.** Les secteurs sont ceux des conseillers
   (`COMMERCIAL_SECTORS`, ADR 0367) ; un code postal hors secteur tombe dans « Autres ». Un artisan
   appartient au secteur de son siège et à chacun de ses métiers ; son objectif est partagé à parts
   égales entre ses métiers.
2. **Le compteur** (`admin_control_tower`, admins) renvoie par artisan les demandes reçues du mois
   par métier (mêmes règles que `admin_lead_targets` : demandes directes à part, demandes retenues
   pour vérification exclues), les demandes déposées par jour, métier et code postal, et les
   campagnes avec leurs dépenses. `packages/core/src/control-tower.ts` (`buildTower`) en tire les
   cases, leur état (critique, en retard, à l'heure, objectif atteint, vide), le retard à date, ce
   qui manque d'ici la fin du mois, les actions du jour et la courbe du mois. Le retard est celui de
   l'artisan, réparti entre ses cases ; un artisan en pause, absent ou invisible est compté à part.
3. **Les campagnes d'une case** (`ad_campaigns`) : canal, budget par jour, statut, lien de la régie
   et un code de lien `/p/<code>`, définitif et unique dans l'espace des liens
   (`app.link_code_taken`). Une demande arrivée par ce lien est rattachée à la campagne
   (`ad_campaign_attributions`) par `attribute_project_partner`, déjà appelée par `analyze-need` :
   partenaire d'abord, sinon campagne hors brouillon. Les dépenses sont saisies jour par jour
   (`ad_campaign_days`) ; dépense ÷ demandes rattachées donne le coût réel d'une demande.
4. **Le budget conseillé** d'une case : demandes qui manquent d'ici la fin du mois ÷ 2,5 artisans
   servis par demande × coût d'une demande, étalé sur les jours restants et arrondi à l'euro. Le
   coût est celui de la case dès 5 demandes rattachées, sinon le coût de référence (réglage
   `pub_cout_demande_reference`, 33 €). La dépense d'une case ne dépasse pas le plafond par artisan
   et par mois (réglage `pub_plafond_artisan_mois`, 80 €) multiplié par ses artisans suivis. Une
   campagne au-delà de 50 € la demande est signalée à couper.
5. **La priorité au moins servi** dans le classement (`app.match_artisans_core`) : entre la
   disponibilité et le Score MENAO, un artisan en essai (abonnement `trialing`), suivi (objectif
   > 0) et sous son objectif mensuel sur 30 jours glissants passe devant, celui qui a le moins reçu
   en premier (`app.artisan_priority_served`, miroir de `priorityServed` dans le cœur). Elle ne
   passe jamais devant la proximité ni la disponibilité, et se coupe par le réglage
   `priorite_moins_servi`. La page « Critères de classement » la décrit.
6. **L'écran** `/admin/tour-de-controle` (admins, affiché par le navigateur, ADR 0419) : chiffres
   du mois, actions du jour, grille des cases, fiche de la case ouverte (artisans le moins servi en
   premier, campagnes, budget conseillé expliqué, saisie des dépenses), courbe du mois ; onglets
   Campagnes et Réglages. La case, l'onglet et la campagne ouverts sont dans l'adresse et lus par
   l'écran : seul le mois relit les données.

## Conséquences

- Pas de connexion aux régies dans ce lot : les campagnes sont déclarées dans MENAO et leurs
  dépenses saisies à la main. Une synchronisation avec Google Ads et Meta demandera un accès à
  leurs comptes (lot suivant).
- La priorité au moins servi modifie le classement présenté aux particuliers : `TODO(legal)`, texte
  de la page « Critères de classement » à faire valider (art. L111-7 du Code de la consommation).
  Elle ne dépend ni de la formule ni d'un paiement.
- Tout est réservé aux administrateurs en double authentification (montants, ADR 0286) ; chaque
  enregistrement est journalisé (`pub.campagne_enregistree`, `pub.depense_saisie`).
- Le plafond d'artisans par case avec liste d'attente et la garantie de démarrage restent des
  décisions à prendre ; la tour affiche déjà le nombre d'artisans que la demande d'une case nourrit.
- Après la fusion : `db push` sur staging ; aucune fonction à déployer.
