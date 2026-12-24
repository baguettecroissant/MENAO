# Fiche Google Play de MENAO

Textes et réponses prêts à copier dans la Play Console (23/12/2026). La fiche Apple reprendra la même
description. Aucun prix, aucune note ni aucun chiffre d'activité : la fiche ne dit que ce que
l'application fait.

## Fiche principale

| Champ                           | Valeur                                                                   |
| ------------------------------- | ------------------------------------------------------------------------ |
| Nom (30 caractères au plus)     | MENAO : artisans et travaux                                              |
| Description courte (80 au plus) | Trouvez un artisan vérifié, signez votre devis et suivez votre chantier. |
| Type, catégorie                 | Application, Maison et intérieur                                           |
| Prix, publicité                 | Gratuite, sans publicité                                                 |
| Pays, langue                    | France, français                                                         |
| E-mail                          | contact@menao.fr                                                         |
| Site                            | https://menao.fr                                                         |
| Politique de confidentialité    | https://menao.fr/confidentialite                                         |
| Suppression du compte           | https://menao.fr/supprimer-mon-compte                                    |

**Description complète** (4 000 caractères au plus)

```text
MENAO réunit les particuliers et les artisans du bâtiment, de la première demande à la fin du chantier.

POUR VOS TRAVAUX
• Décrivez votre projet par écrit ou à la voix, avec des photos.
• Choisissez jusqu'à trois artisans vérifiés près de chez vous.
• Échangez par messages et fixez vos rendez-vous.
• Recevez vos devis et signez-les en ligne.
• Suivez l'avancement du chantier en photos.
• Retrouvez vos devis, factures et documents au même endroit.

POUR LES ARTISANS
• Recevez des demandes près de chez vous et répondez depuis votre téléphone.
• Dictez vos devis : MENAO les met en forme, vous vérifiez et envoyez.
• Gérez votre agenda, vos clients et vos chantiers.
• Suivez vos factures, vos règlements et vos dépenses.
• Partagez des photos et l'avancement avec vos clients.

MENAO ne prend aucune commission sur les chantiers.

Les demandes de travaux ouvrent le 1er avril 2027. D'ici là, les artisans peuvent créer leur compte et préparer leur espace.

Une question ? Écrivez-nous depuis menao.fr/contact.
```

Le paragraphe sur l'ouverture est à retirer le 1er avril 2027.

## Visuels

| Fichier                             | Emplacement           | Texte de remplacement                                                                            |
| ----------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------ |
| `android/icone-512.png`             | Icône                 |                                                                                                  |
| `android/presentation-1024x500.jpg` | Image de présentation | Logo MENAO, « Trouvez l'artisan pro du BTP dont vous avez besoin », deux écrans de l'application |
| `android/1-accueil.jpg`             | Capture 1             | Accueil du particulier : décrire un projet et retrouver son chantier en cours                    |
| `android/2-projet.jpg`              | Capture 2             | Description d'une rénovation de salle de bain, avec photo et dictée                              |
| `android/3-artisans.jpg`            | Capture 3             | Liste d'artisans vérifiés, deux artisans sélectionnés                                            |
| `android/4-suivi.jpg`               | Capture 4             | Suivi d'un chantier en photos et en messages                                                     |
| `android/5-espace-pro.jpg`          | Capture 5             | Accueil de l'artisan : chantier du jour et rendez-vous                                           |
| `android/6-demandes.jpg`            | Capture 6             | Demandes reçues par un artisan, avec le temps restant pour répondre                              |
| `android/7-devis.jpg`               | Capture 7             | Devis en préparation, avec la dictée et les lignes chiffrées                                     |
| `android/8-argent.jpg`              | Capture 8             | Encaissements du mois, règlements à venir et dépenses                                            |

## Contenu de l'application

| Déclaration                       | Réponse                                                                                                                     |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Annonces                          | Non, l'application ne contient pas d'annonces                                                                               |
| Accès à l'application             | Une partie demande un compte : fournir les deux comptes de démonstration (particulier, artisan) et les consignes ci-dessous |
| Public cible                      | 18 ans et plus ; ne s'adresse pas aux enfants                                                                               |
| Actualités, santé, administration | Non                                                                                                                         |
| Fonctionnalités financières       | Aucune : les paiements règlent des travaux, chez Stripe                                                                     |
| Identifiant publicitaire          | Non utilisé (à confirmer dans le fichier de la version : aucune autorisation `AD_ID`)                                       |

**Consignes d'accès, en anglais, une fiche par compte.** Les mots de passe ne sont saisis que dans la
Play Console.

Particulier :

```text
Homeowner demo account. Sign in with "Se connecter", then e-mail and password. It shows projects from request to completion: quote to sign, signed quote, invoice, messages. To send a request, describe a plumbing or tiling job in Nice, for example "Fuite sous l'évier de ma cuisine à Nice (06000)", then choose the demo professional "Atelier Delmas". Public requests open on April 1, 2027; this demo account can already send them. Payments are only for real-world construction services performed outside the app, handled by Stripe. To delete an account: profile menu > "Supprimer mon compte".
```

Artisan :

```text
Building professional demo account. Sign in with "Se connecter", then e-mail and password. It shows requests, quotes, jobs, invoices, calendar and messages. The business subscription is managed outside the app: the app neither sells it nor links to a purchase page.
```

## Classification du contenu

Catégorie du questionnaire : application utilitaire, de productivité, de communication ou autre.

| Question                                                         | Réponse                                                                                  |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Violence, sexualité, langage grossier, substances, jeux d'argent | Non                                                                                      |
| Les utilisateurs peuvent échanger ou partager du contenu         | Oui : messages et photos entre un particulier et l'artisan de son chantier, avis publiés |
| Signalement et modération                                        | Oui : signaler un message ou un avis, l'équipe MENAO l'examine ; bloquer une personne                           |
| Position du téléphone partagée avec d'autres utilisateurs        | Non                                                                                      |
| Contenu en ligne, en dehors du téléchargement initial            | Oui                                                                                      |
| Achat de biens numériques                                        | Non                                                                                      |

## Sécurité des données

Réponses générales :

- L'application collecte des données : **oui**.
- Données chiffrées pendant l'envoi : **oui**.
- Création de compte : **e-mail et mot de passe**, **Google**, **Apple**.
- L'utilisateur peut demander la suppression de son compte et de ses données : **oui**, dans
  l'application et sur https://menao.fr/supprimer-mon-compte.
- Données partagées avec des tiers : **aucune**. Au sens de Google, les prestataires qui agissent sur
  instruction de MENAO et les envois voulus par l'utilisateur (sa demande à l'artisan qu'il choisit)
  ne sont pas du partage.
- Aucune donnée ne sert à la publicité.

| Catégorie                   | Type                                 | Contenu                                                                    | Obligatoire | Pourquoi                                          |
| --------------------------- | ------------------------------------ | -------------------------------------------------------------------------- | ----------- | ------------------------------------------------- |
| Informations personnelles   | Nom                                  | Compte, clients saisis par l'artisan                                       | Oui         | Fonctionnement, gestion du compte                 |
|                             | Adresse e-mail                       | Compte                                                                     | Oui         | Fonctionnement, gestion du compte, communications, marketing |
|                             | Identifiants utilisateur             | Compte MENAO                                                               | Oui         | Fonctionnement, gestion du compte                 |
|                             | Adresse                              | Adresse du chantier, de l'entreprise                                       | Oui         | Fonctionnement                                    |
|                             | Numéro de téléphone                  | Rappel par l'artisan, code par SMS                                         | Oui         | Fonctionnement, sécurité                          |
|                             | Autres informations                  | Date de naissance du dirigeant, pour l'ouverture de son compte de paiement | Non         | Fonctionnement, prévention de la fraude |
| Informations financières    | Infos de paiement                    | Carte saisie chez Stripe, jamais reçue par MENAO                           | Non         | Fonctionnement, prévention de la fraude           |
|                             | Historique des achats                | Règlements des chantiers                                                   | Non         | Fonctionnement                                    |
|                             | Autres informations financières      | Devis, factures et dépenses                                                | Non         | Fonctionnement                                    |
| Messages                    | Autres messages de l'application     | Messagerie entre particulier et artisan                                    | Non         | Fonctionnement                                    |
| Photos et vidéos            | Photos                               | Projet, chantier, profil, tickets                                          | Non         | Fonctionnement                                    |
| Fichiers audio              | Enregistrements vocaux               | Dictée, messages vocaux                                                    | Non         | Fonctionnement                                    |
| Fichiers et documents       | Fichiers et documents                | Justificatifs de l'artisan, pièces jointes                                 | Non         | Fonctionnement, sécurité et conformité            |
| Agenda                      | Événements                           | Heures occupées de l'agenda du téléphone, si l'artisan l'autorise          | Non         | Fonctionnement                                    |
| Activité dans l'application | Interactions                         | Écrans de paiement, relevées par Stripe                                    | Non         | Prévention de la fraude, statistiques             |
|                             | Autre contenu créé par l'utilisateur | Description du projet, avis, notes de chantier                             | Non         | Fonctionnement                                    |
| Identifiants de l'appareil  | Identifiants de l'appareil ou autres | Adresse de notification du téléphone                                       | Non         | Fonctionnement, prévention de la fraude |

À ne pas cocher : position, contacts du téléphone (jamais lus), santé, historique de navigation,
journaux de plantage (aucun outil de relevé dans l'application).

Ces réponses engagent Menao France : les relire avant l'envoi, et à chaque nouveau module.

## Avant la publication

1. Comptes de démonstration, sur la vraie base, avec des données fictives : rejouer
   `supabase/scripts/demo-stores.sql` juste avant l'envoi (dates fraîches, mots de passe gardés). Ils
   envoient des demandes avant l'ouverture, seulement à l'artisan de démonstration (ADR 0530).
2. Essais sur un vrai téléphone Android, dont une notification.
