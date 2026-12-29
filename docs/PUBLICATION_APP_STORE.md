# Publication de MENAO sur l'App Store

État au 29/12/2026. La fiche est créée sur le compte Apple de MENAO FRANCE.

| Repère | Valeur |
|---|---|
| Nom de la fiche | MENAO |
| Identifiant Apple | 6853450223 |
| Identifiant iOS | `fr.menao.mobile` |
| Équipe Apple | `JGG9C4DTPC` (MENAO FRANCE) |
| Version | 1.0.0, iPhone seulement, France seulement, gratuite |

`fr.menao.app` reste bloqué sur l'ancien compte personnel : des versions y ont été envoyées, et une appli jamais publiée ne peut pas être transférée. Android garde `fr.menao.app`.

## Avancement

| # | Étape | Qui | État |
|---|---|---|---|
| 1 | Adhésion Apple Developer de MENAO FRANCE | Direction | Fait le 27/12 |
| 2 | Identifiant iOS et fiche App Store | Claude | Fait le 29/12 |
| 3 | Textes, catégories, prix, pays, captures | Claude | Fait le 29/12 |
| 4 | Classification par âge | Claude | Faite : 18 ans et plus, car les CGU réservent le compte aux majeurs |
| 5 | Questionnaire de confidentialité | Claude, puis accord | Rempli, à publier après accord |
| 6 | Statut de commerçant (règlement européen sur les services numériques) | Direction | À déclarer |
| 7 | Coordonnées du contact et mots de passe des comptes de démonstration | Direction | À saisir dans App Store Connect |
| 8 | Clé App Store Connect et clé des notifications pour Expo | Ensemble | À créer |
| 9 | Construire l'appli et l'essayer sur un iPhone (TestFlight) | Claude, avec accord | Après 8 |
| 10 | Envoyer à la vérification | Claude, avec accord | Après 9 |

Avant l'étape 10 : rejouer les données de démonstration de production, prévues jusqu'au 07/01/2027. Ne pas changer les mots de passe de démonstration pendant l'examen.

## Fiche

- **Sous-titre** : Un artisan près de chez vous
- **Catégories** : Style de vie (principale), Économie et entreprise (secondaire)
- **Assistance** : https://menao.fr/contact
- **Site** : https://menao.fr
- **Confidentialité** : https://menao.fr/confidentialite
- **Choix de confidentialité** : https://menao.fr/supprimer-mon-compte
- **Copyright** : 2026 MENAO FRANCE
- **Description** : celle de Google Play (`apps/mobile/store/fiche-google-play.md`). Le paragraphe sur l'ouverture est à retirer le 1er avril 2027.
- **Mac et Apple Vision Pro** : non proposés, l'appli n'y a pas été essayée.
- **Captures** : huit images, mêmes titres que sur Google Play, au format iPhone 6,9 pouces.

**Texte promotionnel**

> Décrivez vos travaux, choisissez votre artisan et suivez votre chantier au même endroit, du premier message à la réception.

**Mots-clés**

> travaux,rénovation,devis,chantier,plombier,électricien,peintre,maçon,carreleur,bâtiment,dépannage

## Confidentialité (questionnaire Apple)

Mêmes réponses que la « Sécurité des données » de Google Play. Tout est lié au compte et rien ne sert au suivi publicitaire. L'appli ne demande pas la position du téléphone et ne lit pas le carnet de contacts.

| Type de données Apple | Contenu | Usage |
|---|---|---|
| Nom | Compte, clients saisis par l'artisan | Fonctionnement |
| Adresse e-mail | Compte | Fonctionnement, marketing de MENAO |
| Numéro de téléphone | Rappel par l'artisan, code par SMS | Fonctionnement |
| Adresse physique | Chantier, entreprise | Fonctionnement |
| Informations de paiement | Carte saisie chez Stripe, jamais reçue par MENAO | Fonctionnement |
| Autres informations financières | Devis, factures et dépenses | Fonctionnement |
| E-mails ou SMS | Messagerie entre particulier et artisan | Fonctionnement |
| Photos ou vidéos | Projet, chantier, profil, tickets | Fonctionnement |
| Données audio | Dictée, messages vocaux | Fonctionnement |
| Assistance client | Demandes d'aide | Fonctionnement |
| Autre contenu utilisateur | Description du projet, avis, notes, justificatifs | Fonctionnement |
| Identifiant de l'utilisateur | Compte MENAO | Fonctionnement |
| Identifiant de l'appareil | Adresse de notification du téléphone | Fonctionnement |
| Achats | Règlements des chantiers | Fonctionnement |
| Interaction avec le produit | Écrans de paiement, relevées par Stripe | Fonctionnement (fraude), analyses |
| Autres données | Date de naissance du dirigeant, heures occupées de l'agenda | Fonctionnement |

Ces réponses engagent MENAO FRANCE : toute nouvelle donnée collectée par l'appli les modifie.

## Classification par âge

Messagerie entre utilisateurs et contenu publié par les utilisateurs : oui, avec signalement, blocage et modération. Tout le reste : non. Apple calcule 4 ans et plus ; la classification est relevée à 18 ans et plus.

## Points que la vérification d'Apple regardera

| Règle | Situation |
|---|---|
| Compte de test | Deux comptes en production : un particulier et un artisan |
| Suppression du compte dans l'appli | Fait (ADR 0080) |
| Connexion avec Apple à côté de Google | Présente ; passe par la page web de connexion, encore rattachée à l'ancien compte Apple |
| Abonnement artisan | Ni prix ni achat dans l'appli (règle 10). Expliqué dans la note |
| Paiement des chantiers | Service réel rendu hors de l'appli, donc Stripe est permis |
| Appli complète | Les demandes et paiements ouvrent le 1er avril : le compte de test doit montrer un parcours complet |

**Note pour la vérification** (en anglais, langue de l'équipe d'Apple)

> MENAO connects homeowners with building tradespeople in France. Homeowners describe a project, choose a professional, sign quotes and follow the work. Payments made in the app are only for real-world construction services performed outside the app, and go directly to the tradesperson through Stripe. Professionals may have a business subscription managed outside the app; the app does not sell it, show its price or link to a purchase page. Two demo accounts are provided: a homeowner and a professional. Account deletion is available in Account > Delete my account ("Supprimer mon compte").
