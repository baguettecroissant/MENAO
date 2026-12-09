# ADR 0463 — Équipe, comptable et back-office (F-267, lot 6 du test de A à Z)

Date : 09/12/2026 · Statut : accepté

## Contexte

Les deux passes du test de A à Z ont relevé, côté équipe, comptable et back-office : un chef ou un
ouvrier présenté comme gérant (« Mon entreprise », bas du menu « Artisan »), une carte d'accueil
qui mène à une page interdite, l'attribution des chantiers introuvable depuis « Mon équipe » ;
une archive du comptable dont la note annonce des pièces absentes, des factures sans date ni mode
d'encaissement, un compteur « Dépenses sans pièce » sur toutes les périodes et un second envoi du
même mois sans avertissement ; un centre de notifications qui groupe tous les types sous le titre
du plus récent et marque tout comme lu à l'ouverture ; un journal d'audit aux codes bruts et au
« Concerne » vide, des litiges dont la prise en charge et les réponses ne sont pas journalisées,
aucun moyen de classer un démarchage reçu par la page Contact.

## Décisions

1. **Place dans l'équipe** : le nom de la personne connectée n'est présenté comme gérant que pour
   le patron (site et application) ; le bas du menu affiche « Chef d'équipe » ou « Ouvrier » ; la
   carte « Une photo rassure… » n'apparaît qu'avec le droit `storefront`. Ce que voit un chef
   d'équipe côté argent n'est pas tranché ici (question ouverte).
2. **Chantiers d'un membre** : `team_member_chantiers` et `set_team_member_chantiers` (patron ou
   chef, chantiers ouverts de l'entreprise, membre prévenu, journal `equipe_artisan.chantiers`),
   depuis la ligne du membre ; « Renvoyer l'invitation » passe par l'Edge Function team-members
   (action `resend`, membre en attente seulement, même limite que l'invitation).
3. **Export comptable** : la note (`LISEZ-MOI.txt`) décrit ce que contient vraiment l'archive et
   liste les pièces manquantes (dont celles laissées hors de l'archive pour leur taille) ;
   `factures.csv` gagne « Encaissée le » (instantané de la facture) et « Mode d'encaissement »
   (« Paiement en ligne (Stripe) » : une facture n'est émise qu'au paiement en ligne, règle 12),
   aussi dans l'export des factures du site et de l'application. « Envoyer maintenant » d'une
   période déjà envoyée renvoie `already_sent` (409) sans `confirm: true` : avertissement, puis
   « Renvoyer quand même ». Le compteur de dépenses sans pièce porte sur la période envoyée.
4. **Notifications** : groupées par type et par page (`collapseSameLink`), dépliables ; une
   notification est lue quand on l'ouvre, ou toutes avec « Tout marquer comme lu » ; « Suivre ma
   demande » ouvre la demande.
5. **Journal d'audit** : la liste des codes vit dans `@menao/core` (`AUDIT_ACTIONS`), un test
   vérifie qu'elle couvre chaque code écrit par les migrations, et le back-office lui donne un
   libellé par code (`satisfies Record<AuditAction, string>`). `app.admin_audit_rows` nomme le
   chantier, le partenaire ou le conseiller visé ; conversations consultées rangées dans
   « Litiges ». Prise en charge, retour et réponse de l'équipe sur un litige sont journalisés par
   déclencheurs (`litige.pris_en_charge`, `litige.rendu`, `litige.reponse`, sans le texte).
6. **Boîte de réception** : `tickets.junk_at` et `staff_mark_ticket_junk` classent un message de
   la page Contact en indésirable (clos, journalisé, rétablissable).

## Non retenu

- Une table des notifications « vues » distincte de « lues » : l'ouverture d'une notification ou
  « Tout marquer comme lu » suffisent.
- Joindre de force les pièces trop volumineuses : la limite de 150 Mo de l'archive reste ; elles
  sont signalées dans la note.

## Conséquences

Migration `20261210120000_equipe_comptable_admin.sql` à pousser ; fonctions accountant-export,
team-members et notify (contenu des notifications) à déployer. Tout nouveau code d'audit doit
être ajouté à `AUDIT_ACTIONS` et à ses libellés, sinon le test du cœur échoue.
