# 0515 — Grand rangement (F-332)

Date : 20/12/2026

## Contexte

Lot 5 de la refonte « agenda, messagerie, Mon compte ». Un artisan validé réglait encore son
entreprise dans les pages de l'inscription (/pro/onboarding/*), affichées dans la coque de
l'espace pro avec « Enregistrer et continuer », puis renvoyé sur « Mon dossier », doublon de
« Mon entreprise ». La TVA se réglait à trois endroits, le logo à quatre, et plusieurs choses
portaient deux ou trois noms (métiers, fiche, disponibilités, aide). Les huit décisions ci-dessous
ont été validées par l'utilisateur.

## Décision

### Site

1. **Une page par réglage dans « Mon entreprise »** : /pro/entreprise/identite (« Entreprise et
   SIRET »), /logo, /metiers, /zone, /paiements (et /paiements/stripe, avec les en-têtes Stripe
   de l'ADR 0215), /documents (`?type=` gardé, et /documents/assureur), /charte, /formule (et
   /formule/arreter). La fiche se modifie dans « Ma vitrine » : /pro/profil/modifier. Chaque page :
   retour « Mon entreprise » (ou « Ma vitrine »), titre, puis le même contenu que l'étape de
   l'inscription : le corps de chaque étape est un composant partagé (`CompanyStep`,
   `TradesStep`, `ZoneStep`, `PaymentsStep`, `ConnectStripeStep`, `DocumentsStep`,
   `InsurerRequestStep`, `CharterStep`, `PlanStep`, `StopSubscriptionStep`, `ProfileStep`) importé
   par les deux routes, avec `settings` pour les quelques différences. Ces adresses n'ont pas
   d'écran du navigateur (ADR 0413) : la page du serveur s'affiche, « Mon entreprise » reste
   actif dans le menu (préfixe de l'adresse).
2. **Artisan validé** (`inCompanySettings` : validé, suspendu ou radié, qui garde son espace) :
   toute page /pro/onboarding/<étape> le renvoie vers la page correspondante (paramètres gardés,
   ancre suivie par le navigateur ; `#logo` de la fiche et `#emails` des notifications renvoyés
   par le navigateur) ; /pro/onboarding le renvoie vers /pro/entreprise. L'inscription des
   nouveaux artisans ne change pas (parcours guidé, vidéos, « Enregistrer et continuer »).
3. **« Enregistrer »** pour un validé, puis retour à /pro/entreprise avec un message discret
   (`?enregistre=entreprise|metiers|zone`, effacé de l'adresse une fois lu).
4. **Mon entreprise** : toutes les lignes vers ces pages ; dans « Être payé », « Réglages de devis
   et échéancier » (/pro/devis/reglages) et « Envoi au comptable » (/pro/comptable) à la place de
   « Réglages de l'argent ». Tous les liens de l'espace pro qui menaient à /pro/onboarding/*
   (bandeaux de limite, formule verrouillée, secrétaire, Clara, score, accueil, fiche, menu,
   etc.) mènent aux nouvelles pages (`settingsHref`, `stepHref`, `useStepHref`).
5. **TVA dans « Ma TVA et mes factures »** (/pro/entreprise#tva) : le régime répond à la question
   « assujetti ? » (franchise = non ; `save_vat_settings` tient `assujetti_tva` à jour) et le
   numéro de TVA intracommunautaire s'y affiche hors franchise. La page « Entreprise et SIRET » ne
   pose plus la question à un validé (le choix enregistré est gardé). Le taux par défaut reste dans
   les réglages de devis, avec un lien vers « Ma TVA et mes factures » ; la mention de franchise
   des devis y renvoie aussi.
6. **Un seul logo**, « Logo de l'entreprise » (/pro/entreprise/logo) : bouton de Mon entreprise,
   réglages de devis. Choisir « Mon logo » comme image de la fiche reste dans la fiche.
7. **Aide** : le menu du compte de l'artisan n'a plus que « Mon compte » (et « Me déconnecter ») ;
   « Mes échanges avec MENAO » rejoint « Aide et support » (/pro/aide), à côté de « Écrire à
   l'équipe MENAO », et quitte « Mon compte » pour l'artisan seulement.
8. **Notifications** : les préférences (récapitulatifs, e-mails, actualités ; alertes du conseiller)
   ont leur page dans « Mon compte » (/compte/notifications), mêmes formulaires et même
   fonctionnement ; la cloche (/notifications) n'affiche que la liste, avec un lien « Régler ».
9. **Un nom par chose** : « Métiers et certifications », « Ma fiche », « Mes disponibilités »,
   « Aide et support » ; « Mon dossier » et « Mon inscription » seulement pendant l'inscription.

### Application

Même rangement : « Mon entreprise » ouvre les mêmes réglages sous les mêmes noms, la page Moi
n'a plus de doublons, une seule page d'aide (avec les échanges avec l'équipe), un nom par chose.

## Conséquences

- L'ancien « Mon dossier » d'un artisan validé disparaît (sa liste faisait doublon avec Mon
  entreprise) ; les alertes de documents à renouveler et de suspension s'affichent en tête de
  chaque page de réglage.
- Les liens déjà envoyés (e-mails, retours de Stripe vers /pro/onboarding/paiements ou /formule)
  continuent de marcher grâce aux renvois.
- Les tests e2e des artisans validés visent les nouvelles adresses.
