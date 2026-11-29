# ADR 0403 — Agenda idéal, lot 89d : trajets, « En route », équipe, jours libres

- Statut : accepté (« go pour le lot 89d », 29/11/2026). Décisions du 29/11 : temps de route estimés
  gratuitement ; e-mail et notification, pas de SMS. La météo reste à trancher (voir plus bas).
- Fonctionnalité : F-203. Dernier lot de la refonte de l'agenda (ADR 0400 à 0402).

## Décision

- **Temps de route** (`agenda-travel.ts`, cœur) : distance à vol d'oiseau × 1,3, 40 km/h jusqu'à
  15 km de route puis 55 km/h, plus 5 minutes pour se garer, arrondi à 5 minutes (« ≈ 25 min »).
  Aucun service payant. Premier trajet du jour depuis le point de départ de l'artisan (centre de
  son rayon d'intervention, sinon la commune de son adresse), puis d'un rendez-vous à l'autre.
  Bloc rayé « ≈ 25 min de route » avant chaque visite ou jour de travaux (site et appli), route du
  jour et heure de départ dans le résumé, « partez à 13 h 35 » dans la fiche.
- **Lieux** : `artisan_agenda_context()` donne le point de départ, le lieu de chaque chantier visible
  (arrondi à ~100 m, à partir de la position de la demande) et, pour le patron ou le chef d'équipe,
  les membres et les chantiers attribués à chacun.
- **« En route »** (fiche d'un rendez-vous du jour) : l'artisan ou l'ouvrier attribué choisit
  l'arrivée (estimée, 10, 20, 30 ou 45 min) ; le client reçoit `artisan_en_route` (e-mail et
  notification, « Votre artisan arrive vers 14h25 »). Une fois toutes les 20 minutes par chantier.
- **Vue « Équipe »** (site, vue Jour) : une colonne pour le patron (ce qui n'est attribué à
  personne : visites, perso, chantiers sans équipe) et une par membre (ses chantiers attribués).
  Pas sur téléphone, où une colonne par personne ne tient pas.
- **Jours libres d'abord** : les créneaux proposés au client (formulaire du site et de l'appli) et
  ceux de Manon commencent par les jours sans rien d'inscrit dans les 7 jours qui viennent, puis les
  plus proches (`preferFreeDays`, recopié dans `voice-assistant.ts` qui reste sans import). C'est ce
  qu'annonce la vue Mois depuis le lot 89b.
- **Météo : non faite.** Les données publiques de Météo-France demandent un compte sur leur portail
  d'API (à créer par l'utilisateur) et des produits plus complexes qu'un service de prévision par
  point ; Open-Meteo n'est gratuit que pour un usage non commercial. Décision à prendre (règle 15).

## Conséquences

- Mise en service : `db push` (migrations `20261130120000_type_artisan_en_route`,
  `20261130120100_agenda_plus`), `functions deploy notify voice-assistant`.
- Tests : cœur `agenda-travel`, `voice-secretary`, e-mails `artisan_en_route`, pgTAP 191.
