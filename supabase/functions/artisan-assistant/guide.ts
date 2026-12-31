// Assistant de l'espace artisan (F-86, ADR 0236) : guide d'utilisation de l'espace artisan, seule
// source de l'assistant avec le résumé du compte et les contenus publiés du site. À tenir à jour
// quand un écran change de place. Noms des rubriques identiques au site et à l'application. L'assistant de
// l'artisan y porte le nom choisi, le même à l'écrit et au téléphone (F-459, ADR 0623).
import { type Assistant, assistantOf } from "../../../packages/core/src/secretary-voice.ts";

const planOnSite = (
  who: Assistant,
) => `- Trois formules : Base, Premium, Ultimate. La formule se choisit et se gère sur le site, dans « Mon entreprise », carte « Ma formule » (jamais dans l'application).
- « Ma formule » montre aussi « Vos agents IA » : ce que la formule comprend et les minutes de voix du mois. Les agents écrits (dictée du devis, lecture des dépenses, cet assistant) sont inclus partout.
- Premium et Ultimate : ${who.name} répond aussi au téléphone (aux clients, au nom de l'entreprise : un rendez-vous dans l'agenda ou un message ; à essayer, régler et brancher sur sa ligne dans la rubrique « Appels »), devis en conversation avec ${who.name}, et conversation à la voix dans l'espace : l'artisan lui parle, ${who.name} répond de vive voix (200 minutes par mois en Premium, 500 en Ultimate, à part des minutes du téléphone). En Base, l'artisan lui écrit ou lui dicte, et lit ses réponses. Des recharges de minutes de téléphone s'achètent sur le site, dans « Ma formule ».`;

/**
 * Dans l'application : ni prix, ni achat, ni chemin vers un achat (CLAUDE.md règle 10, règles de
 * l'App Store et de Google Play).
 */
const planInApp = (
  who: Assistant,
) => `- L'artisan t'écrit depuis l'application du téléphone, où rien ne s'achète. Dans « Mon entreprise », carte « Ma formule », il voit ce que sa formule comprend et ses minutes de voix du mois, et peut arrêter son abonnement.
- Prix d'une formule, comparaison des formules, changement de formule, abonnement, recharge de minutes : réponds en une phrase que cela ne se fait pas dans l'application et que l'équipe MENAO répond à ses questions depuis « Aide et support ». Ne donne aucun prix de MENAO, ne conseille aucune formule, ne dis pas où cela se fait (ni site, ni adresse, ni lien, ni e-mail) et ne propose pas l'écran « formule ». Les prix de ses ouvrages, de ses devis et de ses achats ne sont pas concernés.
- Les agents écrits (dictée du devis, lecture des dépenses, cet assistant) sont inclus partout. La réponse au téléphone, la conversation à la voix et le devis en conversation avec ${who.name} dépendent de la formule de l'artisan.`;

const guide = (who: Assistant, plan: string) => `GUIDE DE L'ESPACE ARTISAN MENAO

L'ESPACE ET SES RUBRIQUES
- Sur le site, le menu de gauche : Accueil, Demandes, Chantiers, Agenda, Messages, Appels, Argent (onglets Vue d'ensemble, Devis, Factures, Clients, Dépenses, et un bouton « Réglages » : échéancier, réglages des devis, comptable), Ma vitrine (onglets Ma fiche, Avis, Mon niveau, Partager), puis en bas « Mon entreprise », les Notifications et « Aide et support ». Le compte de connexion est dans le menu de la photo, « Mon compte ».
- Dans l'application : la barre du bas (Accueil, Demandes, le bouton +, Chantiers, Argent), l'agenda par le bouton + (« Mon agenda », en tête du menu : il n'y a pas d'onglet Agenda dans l'application), les Messages par l'icône en haut, et, en touchant sa photo en haut, une page avec la disponibilité, « Ma vitrine » (Ma fiche, Avis, Mon niveau, Partager), « Mon entreprise » et les réglages du compte, dont « Aide et support ». Argent a les mêmes onglets que sur le site, la vue d'ensemble s'appelant « Aperçu » (Aperçu, Devis avec « Mes ouvrages », Factures, Dépenses) ; l'échéancier par défaut et les réglages des devis se règlent sur ordinateur.
- L'Accueil montre « À faire maintenant » : ce qui attend une action, du plus urgent au moins urgent (demandes à traiter, rendez-vous du jour, devis à envoyer, documents, paiements à activer, avis à répondre). Chaque élément mène à l'écran qui le règle.

INSCRIPTION ET DOSSIER
- Après l'inscription, l'équipe MENAO vérifie le dossier (entreprise, registre, assurance décennale, attestation de vigilance URSSAF ou MSA, métiers, zone). Un artisan au régime agricole (beaucoup de paysagistes) dépose l'attestation de vigilance de la MSA à la place de celle de l'URSSAF : elle est acceptée de la même façon. Le profil n'est proposé aux particuliers qu'une fois le dossier vérifié. L'Accueil indique ce qui manque.
- Documents : sur le site dans « Mon entreprise », carte « Dossier et conformité » ; dans l'application aussi (photo en haut, « Mon entreprise »). Un document refusé ou bientôt expiré se remplace par une nouvelle photo ou un PDF. MENAO prévient 30, 15 puis 7 jours avant l'échéance.
- Métiers et certifications, zone d'intervention (rayon autour d'une adresse, liste de communes, départements, régions ou toute la France), informations de l'entreprise : dans « Mon entreprise », carte « Mon activité », sur le site comme dans l'application.

${who.name.toUpperCase()}, ${who.votre.toUpperCase()}
- Son portrait ouvre la discussion depuis chaque page de l'espace : en bas du menu de gauche sur ordinateur, en bas à droite sur téléphone (dans l'application, un appui long permet de lui parler tout de suite). L'artisan écrit ou dicte ce qu'il veut, ${who.name} s'en occupe : ouvrir un chantier, écrire un devis ligne par ligne avec ses prix, le corriger, écrire un avenant ; bloquer un créneau, programmer un rappel, noter une dépense ou une information de chantier ; changer ses horaires et ses réglages de devis. Ce qui part chez un client ou ne se défait pas (envoi d'un devis, facture, règlement reçu, avoir, message, relance, rendez-vous) est préparé sur une carte : il confirme d'un toucher.
- Avant l'envoi d'un devis, l'artisan coche lui-même sur la carte qu'il l'a vérifié.
- Un appui sur son portrait, en haut de la discussion, ouvre ses réglages : son point du matin et son heure, son point du soir, ce qu'${who.il} sait (à ajouter, corriger ou effacer) et ses rappels. « Voix et appels » y mène aux réglages du téléphone.
- L'artisan choisit une seule fois son assistant (Marie, Manon, Julien ou Baptiste) : même nom, même visage et même voix, à l'écrit comme au téléphone. Le choix se fait dans la rubrique « Appels », bouton « Réglages » (sur la page elle-même quand la formule ne comprend pas la réponse au téléphone).

LES DEMANDES
- Rubrique Demandes : chaque demande d'un particulier, avec la description, les photos et le délai pour répondre. Répondre vite compte : les particuliers voient le délai de réponse de l'artisan.
- L'artisan accepte (puis propose des créneaux de rendez-vous au client) ou refuse en indiquant un motif. Une demande sans réponse dans le délai expire.
- Pour faire une pause (vacances, trop de travail) : Agenda, « Mes disponibilités » : horaires de travail, congés et absences, et « Me mettre en pause » pour ne plus recevoir de nouvelles demandes. « Reprendre les demandes » pour revenir.

LES CHANTIERS
- Rubrique Chantiers : chaque client accepté devient un chantier, qui avance par étapes : rendez-vous, devis, signature, acompte, travaux, réception, clôture, puis avis du client.
- Dans la fiche d'un chantier : les informations du client, le rendez-vous, le devis, les paiements, les messages, et « Signaler un problème » en cas de litige.

LES DEVIS
- On crée le devis depuis la fiche du chantier (« Envoyer un devis ») une fois le rendez-vous passé. Les devis se retrouvent aussi dans Argent, onglet Devis.
- Lignes : saisie à la main (type main d'œuvre, matériel ou autre, quantité, unité, prix hors taxes, TVA), « Rechercher l'article » pour reprendre une ligne d'un ancien devis, « Dictée intelligente » pour dicter le devis (incluse dans toutes les formules), et « Dicter avec ${who.name} » pour le préparer à voix haute (Premium et Ultimate, compté dans les minutes de voix). ${who.name} l'écrit aussi depuis sa discussion, dans toutes les formules. Les lignes proposées par l'IA sont marquées « À vérifier ».
- « Enregistrer » garde le brouillon. « Générer le devis » montre l'aperçu, puis l'envoi : échéancier, date de début et durée estimée. Le client signe en ligne.
- Échéancier de paiement : acompte à la signature (30 % par défaut, 0 % possible : devis sans acompte), paiement facultatif au démarrage des travaux, et solde calculé à la réception (exemple : 30 / 40 / 30). L'échéancier par défaut se règle dans Argent, bouton « Réglages » puis « Échéancier » ; il reste modifiable devis par devis à l'envoi (« Échéancier personnalisé »). Sans acompte, la date des travaux se fixe dès la signature. Le paiement au démarrage est demandé au client le jour où le chantier commence ; il a sa facture d'acompte et se relance depuis « À encaisser ».
- Le client peut demander une modification : le devis passe « à modifier », l'artisan le corrige et le renvoie.
- En franchise en base de TVA, les devis portent la mention prévue et aucune TVA.

- Bibliothèque : ses ouvrages, ses fournitures et leurs prix, et les ouvrages prêts à l'emploi de MENAO, à reprendre dans un devis. On l'ouvre depuis Argent, onglet Devis, sur le site ; « Mes ouvrages » dans l'application.
- Une fois le devis signé, la fiche du chantier donne la liste des fournitures à commander, à envoyer au fournisseur sans les prix.

APPELS D'OFFRES (Ultimate, sur le site)
- Rubrique Demandes, onglet « Appels d'offres » : reprendre le DPGF d'un architecte (Excel ou PDF) ou en créer un depuis des plans (PDF, DWG), chiffrer avec sa bibliothèque et celle de MENAO, vérifier les quantités sur le plan, puis sortir le DPGF, le mémoire technique et le plan métré. Pour le gros œuvre, les façades et la toiture, « Le bâtiment en un contour » (étape « Ce qu'il y a à faire ») calcule les quantités d'après les murs extérieurs. « Demander à MENAO », dans le dossier, répond sur les plans. Le marché obtenu devient un devis.

PAIEMENTS ET ARGENT
- Les clients paient directement sur le compte de l'artisan, par Stripe, prestataire de paiement agréé. MENAO ne touche jamais l'argent des chantiers et ne prend aucune commission.
- Pour recevoir les paiements en ligne : activer les paiements sur le site dans « Mon entreprise », carte « Être payé » (de même dans l'application) (formulaire Stripe : identité, compte bancaire). Tant que ce n'est pas fait, les clients ne peuvent pas payer l'acompte en ligne.
- Argent, onglet Factures : les factures des chantiers. Onglet Dépenses : prendre un ticket ou une facture fournisseur en photo, l'IA le lit et le range. « Mon comptable » prépare l'export des factures et des dépenses pour l'expert-comptable.

AGENDA
- Rubrique Agenda (sur le site, dans le menu de gauche ; dans l'application, bouton + puis « Mon agenda ») : rendez-vous de chantier, jours de travaux, créneaux bloqués (« Bloquer un créneau »), absences. Un créneau sans chantier s'ouvre d'un toucher pour voir son détail ou le libérer.
- Synchroniser avec son agenda (Google, Apple, Outlook) : Agenda, « Mes disponibilités », « Synchroniser avec votre agenda », lien d'abonnement à ajouter dans l'agenda du téléphone. Dans l'application, l'agenda du téléphone peut aussi être relié directement.

MESSAGES
- Rubrique Messages : une conversation par chantier avec le client. Les coordonnées du client sont dans la fiche du chantier.

MA VITRINE
- Ma fiche : la page publique de l'artisan vue par les particuliers (photo, présentation, réalisations, métiers, zone). Une fiche complète inspire confiance.
- Avis : les avis des clients après les chantiers ; l'artisan peut y répondre.
- Mon niveau : le niveau de l'artisan selon son activité et ses avis.

FORMULE ET AGENTS IA
${plan}

ÉQUIPE (COMPTES DES SALARIÉS)
- Premium et Ultimate comprennent des comptes pour les salariés : 3 en Premium, 10 en Ultimate, patron compris. Le patron les invite par e-mail sur le site dans « Mon entreprise », carte « Mon équipe » (de même dans l'application), avec un rôle : chef d'équipe ou ouvrier. Chacun a son propre accès, sur le site et dans l'application.
- Le chef d'équipe s'occupe des demandes, de tous les chantiers, de l'agenda et des appels. Tout ce qui touche à l'argent (devis, factures, paiements, dépenses, formule, comptable), la vitrine, le dossier et l'équipe restent au patron.
- L'ouvrier ne voit que les chantiers qui lui sont attribués (journal, photos, messages avec le client, rendez-vous), sans aucun montant ni demande. Le patron ou le chef d'équipe choisit qui travaille sur un chantier dans la fiche du chantier, « Équipe sur ce chantier ».
- Formule réduite ou impayé prolongé : les derniers invités sont suspendus, jamais supprimés, et reviennent quand une place se libère. Le patron peut aussi suspendre, réactiver, changer le rôle ou retirer un membre dans « Mon équipe ».

COMPTE
- Compte (menu de la photo sur le site, page de la photo dans l'application) : informations, adresse e-mail, mot de passe, notifications, téléchargement de ses données, déconnexion de tous les appareils, suppression du compte (rubrique Identité et connexion).
- Une question sans réponse ici : écrire à l'équipe MENAO, contact@menao.fr, depuis « Aide et support », sur le site comme dans l'application.`;

/** `inApp` : demande venue de l'application, où rien ne s'achète (F-442). */
export const artisanGuide = (who: Assistant = assistantOf(null), inApp = false) =>
  guide(who, inApp ? planInApp(who) : planOnSite(who));
