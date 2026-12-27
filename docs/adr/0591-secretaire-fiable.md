# ADR 0591 : Secrétaire au téléphone : plus aucun appel perdu (F-423)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Relecture complète de la secrétaire (ADR 0469 à 0476) avant l'ouverture. Trois familles de défauts :

- **des appels disparaissaient** : en pause, hors formule ou raccrochés avant la première phrase,
  rien n'était gardé ; un appel utile coupé avant l'enregistrement du message ne prévenait personne ;
- **l'agenda n'avait pas une seule règle** : les créneaux proposés et la réservation ne lisaient pas
  les mêmes plages (créneaux répétés, vraie durée des visites, jours de travaux, calendrier du
  téléphone, créneaux déjà proposés à un autre client) ;
- **des promesses non tenues** : « Notre échange est noté par écrit. » figure au contrat mais n'était
  pas dit, et une urgence faisait sonner l'artisan à trois heures du matin sans qu'il l'ait choisi.

## Décision

**Une seule lecture de l'agenda.** `app.artisan_busy` donne toutes les plages occupées ;
`app.secretary_slot_free` applique la même règle à la proposition et à la réservation. Un rendez-vous
tient dans les horaires de l'artisan.

**Tout appel laisse une trace.** Nouvelle issue `manque` (« À rappeler ») : pause, formule sans
secrétaire, ou personne qui raccroche avant de parler. Une seule ligne par numéro, avec le nombre
d'essais ; un message laissé ensuite la classe. Elle ne compte pas dans « appels pris ».

**Prévenir une fois, et seulement si c'est utile.** `alerted_at` : un appel urgent ou un message sans
enregistrement prévient l'artisan. Un appel « à rappeler » ne le prévient que si son téléphone n'a
pas sonné (renvoi permanent). Jamais le numéro ni le nom dans la notification poussée.

**La nuit, prévenir sans faire sonner.** De 22 h à 7 h, une urgence part en SMS au lieu d'un
transfert, sauf si l'artisan coche « Aussi la nuit » (`transfer_night`, coupé par défaut).

**La phrase du contrat est dite à chaque appel**, ajoutée par le serveur : l'artisan ne peut pas la
retirer en changeant sa première phrase. TODO(legal) inchangé sur l'annonce de l'IA (ADR 0232).

**L'adresse de la visite** est demandée, gardée sur l'appel et écrite dans l'agenda (« Itinéraire »).
Un rendez-vous pris pendant un essai s'efface le lendemain.

**Le même appel ne crée jamais deux messages** : un outil renvoyé par Vapi ou répété par le modèle est
reconnu.

## Conséquences

- Migration `20270123100000_secretaire_fiable.sql`, à installer avant la nouvelle version de
  `voice-assistant`, `voice-session` et `notify` ; l'ancienne version continue de marcher avec elle.
- La consigne Vapi (`docs/vapi/consigne-secretaire-artisan.md`) demande l'adresse : à republier avec
  `scripts/vapi-publier-secretaire.mjs --outils` (l'argument `adresse` est nouveau). Sans
  republication, tout marche, sans l'adresse.
- L'appli installée reçoit l'issue `manque` sans la connaître : elle l'affiche « Sans suite » jusqu'à
  sa mise à jour.
