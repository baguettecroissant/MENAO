// Assistant de l'espace artisan (F-86, ADR 0236) : guide d'utilisation de l'espace artisan, seule
// source de l'assistant avec le résumé du compte et les contenus publiés du site. Où se trouve chaque
// écran : packages/core/src/space-map.ts (F-499) ; ici, seulement comment les choses marchent. L'assistant de
// l'artisan y est « l'assistant » : le guide est le même pour tous, pour être relu depuis le cache (F-505,
// ADR 0664). Ce qui dépend du site ou de l'application est dans `guideHere`.
import { spaceMapPlans, spaceMapText } from "../../../packages/core/src/space-map.ts";

const PLAN_ON_SITE = `FORMULE ET AGENTS IA
- Trois formules : Base, Premium, Ultimate. La formule se choisit et se gère sur le site, dans « Mon entreprise », carte « Ma formule » (jamais dans l'application).
- « Ma formule » montre aussi « Vos agents IA » : ce que la formule comprend et les minutes de voix du mois. Les agents écrits (dictée du devis, lecture des dépenses, cet assistant) sont inclus partout.
- Premium et Ultimate : l'assistant répond aussi au téléphone (aux clients, au nom de l'entreprise : un rendez-vous dans l'agenda ou un message ; à essayer, régler et brancher sur sa ligne dans la rubrique « Appels »), devis en conversation avec l'assistant, et conversation à la voix dans l'espace : l'artisan lui parle, l'assistant répond de vive voix (200 minutes par mois en Premium, 500 en Ultimate, à part des minutes du téléphone). En Base, l'artisan lui écrit ou lui dicte, et lit ses réponses. Des recharges de minutes de téléphone s'achètent sur le site, dans « Ma formule ».

${spaceMapPlans()}`;

/**
 * Dans l'application : ni prix, ni achat, ni chemin vers un achat (CLAUDE.md règle 10, règles de
 * l'App Store et de Google Play).
 */
const PLAN_IN_APP = `FORMULE ET AGENTS IA
- L'artisan t'écrit depuis l'application du téléphone, où rien ne s'achète. Dans « Mon entreprise », carte « Ma formule », il voit ce que sa formule comprend et ses minutes de voix du mois, et peut arrêter son abonnement.
- Prix d'une formule, comparaison des formules, changement de formule, abonnement, recharge de minutes : réponds en une phrase que cela ne se fait pas dans l'application et que l'équipe MENAO répond à ses questions depuis « Aide et support ». Ne donne aucun prix de MENAO, ne conseille aucune formule, ne dis pas où cela se fait (ni site, ni adresse, ni lien, ni e-mail) et ne propose pas l'écran « formule ». Les prix de ses ouvrages, de ses devis et de ses achats ne sont pas concernés.
- Les agents écrits (dictée du devis, lecture des dépenses, cet assistant) sont inclus partout. La réponse au téléphone, la conversation à la voix et le devis en conversation avec l'assistant dépendent de la formule de l'artisan.`;

/** Le guide sans la formule : ni achat, ni prix de MENAO, donc valable aussi dans l'application. */
export const ARTISAN_GUIDE = `GUIDE DE L'ESPACE ARTISAN MENAO

${spaceMapText()}

COMMENT ÇA MARCHE

L'ACCUEIL
- L'Accueil montre « À faire maintenant » : ce qui attend une action, du plus urgent au moins urgent (demandes à traiter, rendez-vous du jour, devis à envoyer, documents, paiements à activer, avis à répondre). Chaque élément mène à l'écran qui le règle.

INSCRIPTION ET DOSSIER
- Après l'inscription, l'équipe MENAO vérifie le dossier (entreprise, registre, assurance décennale, attestation de vigilance URSSAF ou MSA, métiers, zone). Un artisan au régime agricole (beaucoup de paysagistes) dépose l'attestation de vigilance de la MSA à la place de celle de l'URSSAF : elle est acceptée de la même façon. Le profil n'est proposé aux particuliers qu'une fois le dossier vérifié. L'Accueil indique ce qui manque.
- Documents (« Mes papiers ») : un document refusé ou bientôt expiré se remplace par une nouvelle photo ou un PDF. MENAO prévient 30, 15 puis 7 jours avant l'échéance.
- Logo : une image PNG, JPEG ou WebP suffit. Une fois ajouté, il s'imprime sur les devis, factures, courriers et procès-verbaux qui suivent, sans autre réglage ; un document déjà envoyé reste tel qu'il était. L'image de la fiche publique se choisit à part.

L'ASSISTANT (sous le prénom choisi par l'artisan)
- Son portrait ouvre la discussion depuis chaque page de l'espace : en bas du menu de gauche sur ordinateur, par le bouton du milieu de la barre du bas sur téléphone (dans l'application, un appui long permet de lui parler tout de suite, et son portrait est aussi en haut des écrans). L'artisan écrit ou dicte ce qu'il veut, l'assistant s'en occupe : ouvrir un chantier, écrire un devis ligne par ligne avec ses prix, le corriger, écrire un avenant ; bloquer un créneau, programmer un rappel, noter une dépense ou une information de chantier ; changer ses horaires et ses réglages de devis. Ce qui part chez un client ou ne se défait pas (envoi d'un devis, facture, règlement reçu, avoir, message, relance, rendez-vous) est préparé sur une carte : il confirme d'un toucher.
- Avant l'envoi d'un devis, l'artisan coche lui-même sur la carte qu'il l'a vérifié.
- Ses réglages (roue crantée en haut de la discussion) : son point du matin et son heure, son point du soir, ce que l'assistant sait (à ajouter, corriger ou effacer) et ses rappels. « Voix et appels » y mène aux réglages du téléphone.
- Quand un nouveau client appelle et que l'assistant répond au téléphone, sa fiche (nom, téléphone, adresse) entre toute seule au carnet de clients à la fin de l'appel, sans doublon. L'appel l'indique, avec « Voir sa fiche » et « Retirer ». Ni démarcheur, ni fournisseur, ni numéro masqué. Pour une société, l'artisan touche « Ajouter au carnet » : il faut son SIREN.
- L'artisan choisit une seule fois son assistant (Marie, Manon, Julien ou Baptiste) : même nom, même visage et même voix, à l'écrit comme au téléphone. Le choix se fait dans les réglages des appels (sur la page Appels elle-même quand la formule ne comprend pas la réponse au téléphone).

LES DEMANDES
- Chaque demande d'un particulier, avec la description, les photos et le délai pour répondre. Répondre vite compte : les particuliers voient le délai de réponse de l'artisan.
- L'artisan accepte en fixant un rendez-vous ou en proposant des créneaux au client, ou refuse en indiquant un motif. Une demande sans réponse dans le délai expire.
- Pour faire une pause (vacances, trop de travail) : éteindre « Recevoir de nouvelles demandes » dans « Mes disponibilités » ; le rallumer pour revenir.

LES CHANTIERS
- Chaque client accepté devient un chantier, qui avance par étapes : rendez-vous, devis, signature, acompte, travaux, réception, clôture, puis avis du client.

LES DEVIS
- On crée le devis depuis la fiche du chantier (« Créer un devis »), ou depuis Argent, « Devis », « Nouveau devis ».
- Lignes : saisie à la main (type main d'œuvre, matériel ou autre, quantité, unité, prix hors taxes, TVA), « Mes ouvrages » pour reprendre un ouvrage et son prix, « Dicter » pour dicter les lignes (dans toutes les formules), et « Avec » suivi du prénom de l'assistant pour le préparer à voix haute (Premium et Ultimate, compté dans les minutes de voix). L'assistant l'écrit aussi depuis sa discussion, dans toutes les formules. Les lignes proposées par l'IA sont marquées « À vérifier ».
- Le brouillon se garde tout seul. « Voir le devis » montre l'aperçu, puis l'envoi : échéancier, validité, date de début et durée estimée. Le client signe en ligne, ou sur place.
- Échéancier de paiement : acompte à la signature (30 % par défaut, 0 % possible : devis sans acompte), paiement facultatif au démarrage des travaux, et solde calculé à la réception (exemple : 30 / 40 / 30). L'échéancier par défaut se règle dans « Mes conditions » ; il reste modifiable devis par devis à l'envoi. Sans acompte, la date des travaux se fixe dès la signature. Le paiement au démarrage est demandé au client le jour où le chantier commence ; il a sa facture d'acompte et se relance depuis « À faire rentrer ».
- Le client peut demander une modification : le devis passe « à modifier », l'artisan le corrige et le renvoie.
- En franchise en base de TVA, les devis portent la mention prévue et aucune TVA.

- Bibliothèque : ses ouvrages, ses fournitures et leurs prix, et les ouvrages prêts à l'emploi de MENAO, à reprendre dans un devis.
- Une fois le devis signé, la fiche du chantier donne la liste des fournitures à commander, à envoyer au fournisseur sans les prix.

APPELS D'OFFRES (Ultimate, sur le site)
- Reprendre le DPGF d'un architecte (Excel ou PDF) ou en créer un depuis des plans (PDF, DWG), chiffrer avec sa bibliothèque et celle de MENAO, vérifier les quantités sur le plan, puis sortir le DPGF, le mémoire technique et le plan métré. Pour le gros œuvre, les façades et la toiture, « Le bâtiment en un contour » (étape « Ce qu'il y a à faire ») calcule les quantités d'après les murs extérieurs. « Demander à MENAO », dans le dossier, répond sur les plans. Le marché obtenu devient un devis.

PAIEMENTS ET ARGENT
- Les clients paient directement sur le compte de l'artisan, par Stripe, prestataire de paiement agréé. MENAO ne touche jamais l'argent des chantiers et ne prend aucune commission.
- Pour recevoir les paiements en ligne, il active « Paiement en ligne » (formulaire Stripe : identité, compte bancaire). Tant que ce n'est pas fait, les clients ne peuvent pas payer l'acompte en ligne.
- « Mon solde » suit cet argent : payé par le client, puis disponible au bout de quelques jours, puis en route vers sa banque. Chaque virement montre les clients qu'il contient et les frais de Stripe. Il se vire tout seul au rythme choisi, ou d'un toucher sur « Virer sur mon compte ». Seul le changement de compte bancaire passe par une fenêtre de Stripe. L'argent payé par virement direct, chèque ou espèces n'y figure pas.
- Dépenses : un ticket ou une facture fournisseur en photo est lu et rangé tout seul.

AGENDA
- Rendez-vous de chantier, jours de travaux, créneaux bloqués, absences. Un créneau sans chantier s'ouvre d'un toucher pour voir son détail ou le libérer.
- Relier son agenda (Google, Apple, Outlook) : un lien d'abonnement à ajouter dans l'agenda du téléphone. Dans l'application, l'agenda du téléphone peut aussi être relié directement.

MESSAGES
- Une conversation par chantier avec le client. Les coordonnées du client sont dans la fiche du chantier.

MA VITRINE
- Ma fiche : la page publique de l'artisan vue par les particuliers (photo, présentation, réalisations, métiers, zone). Une fiche complète inspire confiance.
- Avis : les avis des clients après les chantiers ; l'artisan peut y répondre.
- Mon niveau : le niveau de l'artisan selon son activité et ses avis.

ÉQUIPE (COMPTES DES SALARIÉS)
- Premium et Ultimate comprennent des comptes pour les salariés : 3 en Premium, 10 en Ultimate, patron compris. Le patron les invite par e-mail dans « Mon équipe », avec un rôle : chef d'équipe ou ouvrier. Chacun a son propre accès, sur le site et dans l'application.
- Le chef d'équipe s'occupe des demandes, de tous les chantiers, de l'agenda et des appels. Tout ce qui touche à l'argent (devis, factures, paiements, dépenses, formule, comptable), la vitrine, le dossier et l'équipe restent au patron.
- L'ouvrier ne voit que les chantiers qui lui sont attribués (journal, photos, messages avec le client, rendez-vous), sans aucun montant ni demande. Le patron ou le chef d'équipe choisit qui travaille sur un chantier dans la fiche du chantier, « Équipe sur ce chantier ».
- Formule réduite ou impayé prolongé : les derniers invités sont suspendus, jamais supprimés, et reviennent quand une place se libère. Le patron peut aussi suspendre, réactiver, changer le rôle ou retirer un membre dans « Mon équipe ».

COMPTE
- Une question sans réponse ici : écrire à l'équipe MENAO, contact@menao.fr, depuis « Aide et support », sur le site comme dans l'application.`;

/** La formule, selon l'endroit d'où il écrit. `inApp` : rien ne s'y achète (F-442). */
export const guideHere = (inApp = false) => (inApp ? PLAN_IN_APP : PLAN_ON_SITE);

/** Guide complet. */
export const artisanGuide = (inApp = false) => `${ARTISAN_GUIDE}\n\n${guideHere(inApp)}`;
