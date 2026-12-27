# ADR 0593 : La secrétaire reconnaît le client qui appelle (F-425)

- Statut : accepté
- Date : 2026-12-27

## Contexte

La secrétaire téléphonique traitait chaque appel comme un premier appel : elle redemandait son nom à un
client dont le chantier est en cours, ne savait pas dire quand l'artisan passe, prenait un second
rendez-vous quand on voulait déplacer le premier, et proposait toujours les trois prochains créneaux,
même à quelqu'un qui demande « jeudi après-midi ». Le client d'un rendez-vous pris au téléphone ne
recevait aucun rappel, alors qu'un rendez-vous pris sur MENAO en a un.

## Décision

1. **Reconnaître le numéro.** `voice_secretary_caller` rend, pour le numéro authentifié par Vapi, le
   prénom, le chantier en cours et son étape, le prochain passage, le rendez-vous pris au téléphone et
   le dernier message resté sans réponse. Jamais de montant, d'adresse, de nom de famille ni de
   numéro. Le texte est écrit par le cœur (`parseSecretaryCaller`) et tient dans la variable
   `{{client}}` ; au-delà d'une seconde et demie, l'appel est pris sans.
2. **Chercher avec les mots du client.** `secretaire_creneaux` reçoit `souhait` (« jeudi matin »,
   « la semaine prochaine en fin de journée »). La date est calculée par `spokenWish`, jamais par le
   modèle, et le résultat dit si le souhait a pu être tenu.
3. **Déplacer et annuler.** `secretaire_deplacer` et `secretaire_annuler` retrouvent le rendez-vous par
   le numéro qui appelle, jamais par un argument du modèle : numéro masqué, appel d'essai ou autre
   numéro, elle prend un message. Seuls les rendez-vous pris au téléphone sont concernés ; une visite
   MENAO ou un jour de chantier reste à l'artisan. L'agenda suit, l'artisan est prévenu, l'appel garde
   une trace (« A déplacé son rendez-vous du… au… »), et le client reçoit un SMS.
4. **Rappeler la veille.** Entre 18 h et 21 h, un SMS part pour chaque rendez-vous de demain pris au
   téléphone, vers un portable français, au nom de l'entreprise, avec le numéro où prévenir. Il suit le
   réglage « Rappels à vos clients », la formule et les SMS du mois. L'envoi relit la base : un
   rendez-vous annulé ou déplacé entre-temps ne part pas.

## Conséquences

- Quelqu'un qui appelle avec le téléphone d'un client peut entendre son prénom et la date du prochain
  passage, et annuler le rendez-vous pris depuis ce téléphone. C'est le même niveau de confiance qu'un
  secrétariat qui reconnaît un numéro ; la consigne demande de ne rien réciter et d'arrêter dès que la
  personne dit être quelqu'un d'autre.
- La consigne et les outils doivent être publiés dans Vapi (`scripts/vapi-publier-secretaire.mjs
  --outils`, qui crée désormais les outils absents) après la migration et les fonctions. Dans l'ordre
  inverse, les outils inconnus répondraient par une erreur et un message serait pris.
- Les clients du carnet dont la visite n'a pas été prise au téléphone n'ont toujours pas de rappel par
  SMS : décision à prendre.
- TODO(legal) : SMS de service à un particulier au nom de l'artisan (même question qu'à l'ADR 0239).
