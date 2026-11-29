# ADR 0400 — Agenda idéal, lot 89a : la base de l'agenda

- Statut : accepté. Demande du 29/11/2026 : « le meilleur agenda, au point de rendre jaloux Google
  Calendar ». Maquette lot 89 (8 planches) validée le 29/11 (« go »). Décisions : notifications par
  e-mail et notification seulement (pas de SMS « en route » ni de déplacement) ; pas d'onglet Agenda
  dans l'appli (il reste dans « Actions rapides › Mon agenda ») ; temps de route estimé gratuitement
  et météo par l'open data de Météo-France (lot 89d).
- Fonctionnalité : F-200. Premier des quatre lots : 89a base et calculs, 89b site (vues jour,
  semaine, mois, liste, création en glissant, glisser-déposer), 89c appli (jour et mois), 89d
  trajets, météo, « en route », vue équipe, jours libres.

## Décision

- **Durée des visites** : `appointments.duration_minutes` (15 min à 8 h, 60 par défaut, comme
  avant). `artisan_update_appointment` change l'heure et la durée d'une visite planifiée (patron ou
  chef) ; le client est prévenu par la notification existante quand l'heure change, et le rappel de
  la veille repart.
- **Chantier sur plusieurs jours** : table `chantier_work_slots`, une plage horaire par jour de
  travaux (16 h au plus). Écriture par `artisan_save_work_slot` (ajouter ou modifier un jour),
  `artisan_plan_work_days` (plusieurs jours, mêmes horaires, 60 au plus) et
  `artisan_delete_work_slot` : patron ou chef d'équipe, chantier ni annulé, ni clos, ni refusé, un
  an à l'avance au plus, 120 jours à venir par chantier. Lecture (RLS) : l'entreprise (patron, chef,
  ouvrier attribué au chantier), le client du chantier (ses dates de travaux), l'équipe MENAO. Dans
  l'agenda, chaque jour s'affiche avec son rang (« J2/3 ») et remplace le simple « démarrage » ; un
  chantier sans jours de travaux garde son démarrage.
- **Créneaux « perso / bureau »** : `artisan_blocked_slots.place` (lieu) et `repeat_until`
  (répétition chaque semaine, un an au plus). `save_artisan_blocked_slot` ajoute ou modifie un
  créneau ; `add_artisan_blocked_slot` reste pour les écrans actuels. Les occurrences se calculent à
  la lecture, à la même heure de Paris malgré le changement d'heure (`weeklyOccurrences` dans le
  cœur, `app.blocked_slot_occurrences` en base). Supprimer une occurrence supprime la série (les
  exceptions viendront si le besoin se confirme). Les créneaux restent lisibles par toute
  l'entreprise, comme décidé pour les comptes d'équipe (ADR 0241).
- **Créneaux proposés au client** (ADR 0222) : lus dans l'agenda tant que le client n'a pas choisi
  (`propose`, en pointillés) ; ils ne partent pas dans le calendrier du téléphone et ne comptent pas
  comme occupés dans le remplissage ni dans les jours libres.
- **Abonnement .ics et secrétaire** : `artisan_calendar_events` donne les visites à leur durée, les
  jours de travaux et chaque occurrence des créneaux répétés ; `voice_secretary_agenda` (Manon) les
  compte comme occupés, pour ne plus proposer un rendez-vous pendant un chantier.
- **Cœur** (`@menao/core`) : `agendaItemsFrom` (types `chantier` et `propose`, durées, rangs,
  répétitions), `parseQuickEntry` (saisie en langage naturel, locale et sans IA : type, titre, jour
  ou plage de jours, heure, durée), `monthWeeks` et `shiftMonth` (vue mois), `weekFill`
  (remplissage de la semaine dans les horaires) et `freeDays` (jours travaillés sans rien
  d'inscrit).
- Écrans actuels : ils affichent déjà les nouveaux types (vert pour un jour de travaux, pointillés
  pour un créneau proposé, qui ouvre la demande). La nouvelle interface arrive avec les lots 89b et
  89c.

## Conséquences

- Mise en service : `db push` (migration `20261130090000_agenda_ideal_base`). Aucune fonction Edge
  à redéployer.
- Tests : cœur (`agenda`, `agenda-entry`, `agenda-month`, `phone-calendar`) et pgTAP 189.
