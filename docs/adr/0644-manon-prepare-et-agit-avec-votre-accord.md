# 0644 — Manon prépare d'elle-même, et agit seule quand l'artisan le lui confie (F-483)

Date : 30/12/2026

## Contexte

L'assistante (ADR 0590, 0620) attendait qu'on lui parle. L'artisan veut l'inverse : ouvrir MENAO et
trouver les choses déjà faites, avec un seul mot à dire. La règle « rien ne part sans confirmation »
empêchait aussi de lui confier un geste répétitif.

## Décision

- **Elle prépare sans qu'on demande** (`assistant_preparations`) : un avis, trois créneaux et un message
  pour chaque demande ; la réponse à un message, avec le chantier décalé si le client est absent ; la
  relance d'un devis sans réponse ; la relecture d'un devis avant l'envoi. Un déclencheur ou le balayage
  horaire crée la ligne, la fonction Edge `artisan-prepare` (Sonnet) écrit les mots, `packages/core`
  calcule les créneaux, le décalage, le conseil et les points chiffrés.
- **L'artisan tranche** depuis l'accueil (« C'est prêt »), la demande, la conversation ou le devis.
- **Le temps d'annuler** : tout départ attend 10 minutes (2 ou 30 au choix). Rien ne part entre 19 h et
  8 h, ni le dimanche. Un retard annoncé fait exception : chaque minute compte.
- **La confiance se donne geste par geste** (`assistant_settings.confiance`) : au départ elle demande
  tout, sauf le rappel de la veille que MENAO envoyait déjà. Après dix accords de suite sans rien
  changer, elle propose de s'en occuper. L'artisan reprend la main quand il veut, et ce qui allait partir
  attend alors son accord.
- **Toujours avec l'artisan** : devis, factures, argent, refus d'une demande, annulation d'un chantier,
  chantier décalé. Aucun de ces gestes n'a de réglage.
- **Clients sans compte MENAO** : jamais seule. Elle écrit, le SMS part du téléphone de l'artisan.
- **Une réponse ne part seule que si elle est simple et vérifiable** : chacun de ses chiffres vient du
  devis, de l'agenda ou de la conversation, sans lien ni adresse (`safeToSendAlone`).
- **Elle s'efface si la situation change** : le client a réécrit, l'artisan a répondu, le créneau est
  pris, la demande est close. La base le vérifie au départ, pas seulement à la préparation.
- **« La journée de Manon »** montre ce qui va partir, ce qui est fait, et par qui c'était décidé.

## Conséquences

- Le patron seul : l'équipe ne voit ni la pile ni le journal, la base le refuse.
- Coût : environ un centime de dollar par préparation, sans quota (300 par jour et par entreprise au
  plus, garde contre l'emballement).
- L'application native reçoit les notifications mais n'a pas encore le journal : c'est l'étape suivante.
- **« Faire seule » est fermé au lancement** (`platform_settings.manon_fait_seule`, faux par défaut) : le
  choix est caché, la base le refuse, et rien de nouveau ne part sans accord. Le rappel de la veille,
  déjà automatique, continue. À ouvrir quand l'avocate aura répondu et que l'application aura le journal.
- TODO(legal) : comment dire au client qu'un message a été envoyé par l'assistante sans relecture. À
  trancher par l'avocate avant d'ouvrir l'autonomie aux artisans.
