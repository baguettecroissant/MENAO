# ADR 0464 — Suivi du chantier (F-268, lot 8a du test de A à Z)

Date : 09/12/2026 · Statut : accepté

## Contexte

Le test de A à Z a relevé une trentaine d'écarts sur le suivi d'un chantier, de la visite à la
levée des réserves : visite restée « planifiée » après le devis, « Maintenant » affiché sur un
rendez-vous de l'après-midi, « Fin des travaux à déclarer » dès la première minute d'un chantier de
trois jours, paiement du démarrage absent de l'historique, aucune photo possible sur les réserves
ni sur leur levée, prochaine intervention du client qui ignorait les jours de travaux, photos
lentes ou grises, écrans du particulier figés, premiers appuis perdus.

## Décisions

1. **Visite faite** : `transition_chantier()` passe le rendez-vous planifié à `effectue` (nouvelle
   valeur de `appointment_status`) dès que le chantier quitte « Rendez-vous planifié » (devis
   envoyé, signé…) ; une migration rattrape les rendez-vous oubliés. Une visite faite reste dans
   l'agenda si elle est passée, n'apparaît plus si elle était à venir.
2. **Paiement du démarrage journalisé** : nouvel événement `demarrage_paye`, transition d'un état
   vers lui-même (en cours, travaux terminés, réserves, réception, litige) appelée par
   `record_payment`, donc inscrite dans `chantier_events` comme l'acompte.
3. **Photos de la réception** : table `reception_photos` (RLS : parties et équipe en lecture,
   aucune écriture directe), fichiers dans le bucket privé `chantier-photos/<chantier>/reception/`
   et liens signés. Ajout par `process-upload` (but `reception_photo`, phase `reserve` pour le
   client, `levee` pour l'entreprise) qui appelle `record_reception_photo` (étape vérifiée, 20
   photos par phase).
4. **Heure de Paris partout** : « Maintenant » seulement pour l'élément commencé (`artisanDay`
   renvoie `running`) ; « Travaux en cours jusqu'au … » tant que le dernier jour de travaux n'est
   pas arrivé (`worksUnderway`), la fin restant déclarable par un lien ; la tranche due est
   « à encaisser » (`trancheDue`) dans « Argent du chantier ».
5. **Prochaine intervention du client** : jours de travaux à venir compris
   (`upcomingIntervention(…, workSlots)`), dans l'appli et sur le site.
6. **Liste des chantiers** : `artisan_chantiers` renvoie la photo de la demande, la première photo
   du suivi (la couverture ne change plus à chaque photo) et la fin du dernier jour de travaux.
7. **Premier jour de travaux** : `artisan_confirm_start` aligne le premier créneau sur l'heure de
   démarrage choisie (14 h 30 au lieu de 8 h).
8. **Appli** : liens signés gardés tant qu'ils sont valables (photos qui ne redeviennent pas
   grises au retour), photos envoyées trois par trois, onglet « Chantiers » du particulier relu en
   direct (ADR 0459), geste retour coupé pendant qu'on fait glisser un curseur de note, fond sous
   la barre d'état de la fiche, pièce jointe en attente envoyée avec le texte, « Envoyer » qui
   répond dès le toucher.
9. **Site** : « Paiement reçu, merci » au retour de Stripe, la fiche se relisant jusqu'à la
   confirmation ; fiche pro relue après « Enregistrer la nouvelle date » ; même nom d'étape que
   l'appli (« Acompte reçu », « Date fixée ») ; contrôle du démarrage sur l'heure d'arrivée seule.

## Non retenu

- Photos de visite (point 29) : à qui les montrer (client ou artisan seul) reste à décider.
- Envoi des photos des réserves depuis le site : la base et la fonction sont prêtes, l'écran du
  site viendra avec un prochain lot.
- Regroupement des notifications (point 24) et temps de réponse des pages de paiement du site
  (P2-28) : à mesurer sur l'environnement en ligne.

## Conséquences

- Une ancienne version de l'appli lit `effectue` comme un état inconnu : déployer le site, puis
  pousser les migrations, et publier une nouvelle version de l'appli.
- Après fusion : `supabase db push` (20261210130000, 20261210130100), déployer `process-upload`.
