# ADR 0480 — « Mon client » : devis pour les clients de l'artisan (F-285, lot 111 B)

Date : 14/12/2026 · Statut : accepté

## Contexte
Jusqu'ici, un devis MENAO naissait toujours d'une demande d'un particulier inscrit. Pour devenir
l'outil de devis de tous les chantiers de l'artisan (face à Obat, Tolteck, Batappli, EBP), il doit
pouvoir chiffrer pour ses propres clients, particuliers ou entreprises, sans leur demander de
compte. Verrou levé par l'utilisateur le 14/12/2026, avec la consigne de ne rien casser de
l'existant. Décisions du lot 111 : ouvert avant le 1er avril, clients pros réservés à Premium et
Ultimate, avis seulement sur invitation après réception et paiement enregistré (lot C/D).

## Décision
- **Carnet** : table `clients` (RLS : lecture par l'entreprise ; écritures par RPC
  `artisan_save_client`, `artisan_archive_client`). Particulier ou professionnel (raison sociale,
  SIREN, TVA). Droit `clients_pro` dans `plans.limites.agents` (Premium, Ultimate), lu par
  `my_ai_agents` et refusé par la base sinon. Les clients venus par MENAO apparaissent dans le
  carnet (`artisan_clients`) en lecture seule.
- **Chantier du carnet** : `chantiers.origin` (`menao` | `client`) et `client_id` ;
  `particulier_id`, `project_id` et `request_id` deviennent facultatifs, avec la contrainte
  `chantiers_origine` (une origine, ses liens). Création par `artisan_create_client_chantier`, qui
  passe par `transition_chantier()` (`demande_envoyee` → `rdv_planifie` sur l'événement
  `chantier_client`), sans rendez-vous. Tout le reste du parcours (éditeur, envoi, signature,
  échéancier) est celui d'un chantier MENAO.
- **Lien personnel** : `quote_links` garde l'empreinte SHA-256 d'un jeton de 64 caractères, jamais
  le jeton ; un nouveau lien est créé à chaque envoi ou partage, et reste valable tant qu'il n'est
  pas révoqué (le devis remplacé, expiré ou signé s'affiche comme tel). Page publique
  `/devis/<jeton>` (noindex, sans référent, exclue de robots.txt), ouverte sans compte par le
  proxy ; PDF et logo servis par le même jeton. Le client lit, signe (Yousign, mêmes contrôles que
  `record_quote_signature`), refuse ou demande une modification (`app.request_quote_revision`,
  partagée avec le particulier MENAO). Ouvertures comptées par `client_quote_opened`, une fois par
  visite, jamais celles de l'artisan.
- **E-mails** : notification `devis_client` (envoi, signé, relances) par Resend via
  `NotificationProvider`, sans lien de préférences ; le lien n'est remis qu'au moment de l'envoi
  puis retiré de la notification.
- **Relances** : délai (0 à 30 jours, 3 par défaut), relance 3 jours avant la fin de validité et
  un mot de l'artisan, dans les réglages de devis (`artisan_set_quote_reminders`).
- **Écrans** : onglet « Clients » d'Argent et bouton « Nouveau devis » (site) ; « Nouveau devis »
  et « Mes clients » dans l'appli ; fiche chantier avec la pastille « Mon client », sans
  messagerie, demande, expertise ni signalement MENAO, et la carte « Mon client » (lien à copier
  ou partager, renvoi par e-mail, suivi d'ouverture).

## Reporté
- Paiement par carte depuis le lien, virement et chèque enregistrés à la main, réception et solde
  des chantiers du carnet : lot C (les paiements Stripe restent fermés avant l'ouverture).
- Signature sur place et délai de rétractation : lot D.
- Options choisies par le client sur le lien ; envoi du lien par SMS (Brevo) ; recherche au
  registre des entreprises dans l'appli (le site la propose déjà).

## TODO(legal)
- Mentions obligatoires d'un devis pour un client professionnel (autoliquidation, pénalités).
- Sous-traitance RGPD : MENAO traite les données des clients de l'artisan pour son compte.
- Consentements demandés au signataire par lien (`LINK_SIGNATURE_CONSENTS`, sans CGU MENAO).

## Conséquences
Aucun changement pour un chantier MENAO : les fonctions réécrites gardent leur résultat (tests
pgTAP existants inchangés, une transition de plus dans le test 14). Le document d'un devis
reste le même ; seules les nouvelles clés apparaissent pour un client du carnet.

## Mise à jour du 2 janvier 2027 (F-517)

Les clients professionnels sont ouverts à toutes les formules, Base comprise : le logiciel seul (ADR
0674) les comprend à 79 €, et presque tout artisan a un jour un syndic, une SCI ou un commerce pour
client. Les factures de situation restent à Premium et Ultimate.
