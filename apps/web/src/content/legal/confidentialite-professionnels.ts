import type { LegalDocument } from "./types";

/**
 * Protection des données des professionnels (aussi annexe 4 de leur contrat).
 * Texte du cabinet d’avocats AB-Juris (F-380, ADR 0550), repris mot pour mot : ne pas le modifier ici.
 */
export const confidentialiteProfessionnels: LegalDocument = {
  title: "Politique de confidentialité des professionnels",
  intro: "Les données des professionnels et de leurs équipes, et leurs droits.",
  updatedAt: "2026-12-26",
  blocks: [
    {
      type: "p",
      text: "Vous êtes un particulier ? Lisez la [politique de confidentialité des particuliers](/confidentialite).",
    },
    {
      type: "h2",
      id: "preambule",
      text: "Préambule",
    },
    {
      type: "p",
      text: "La présente déclaration relative à la protection des données à caractère personnel (ci-après désignée la « DÉCLARATION » ou la « POLITIQUE DE CONFIDENTIALITÉ ») a pour objet de définir les conditions et modalités de collecte, d’utilisation, de conservation et de partage des données à caractère personnel que la Société MENAO FRANCE (ci-après désignée « MENAO FRANCE » ou la « SOCIÉTÉ ») est amenée à traiter dans le cadre de l’accès et de l’utilisation de sa plateforme (ci-après désignée la « PLATEFORME ») par les PROFESSIONNELS inscrits, ainsi que de la fourniture des services qui leur sont proposés.",
    },
    {
      type: "p",
      text: "La présente DÉCLARATION s’adresse aux PROFESSIONNELS utilisant la PLATEFORME MENAO FRANCE, ainsi qu’aux personnes physiques intervenant pour leur compte, notamment leurs représentants légaux, salariés et collaborateurs, lorsque leurs données à caractère personnel sont traitées par MENAO FRANCE.",
    },
    {
      type: "p",
      text: "Les traitements de données à caractère personnel sont réalisés conformément à la réglementation applicable, et notamment au règlement (UE) 2016/679 du 27 avril 2016 relatif à la protection des données à caractère personnel (ci-après désigné le « RGPD ») et à la loi n° 78-17 du 6 janvier 1978 modifiée.",
    },
    {
      type: "p",
      text: "La présente DÉCLARATION concerne les traitements pour lesquels MENAO FRANCE intervient en qualité de responsable de traitement. Lorsque MENAO FRANCE traite des données à caractère personnel pour le compte d’un PROFESSIONNEL, en qualité de sous-traitant, les conditions de ce traitement sont encadrées par l’accord de sous-traitance conclu entre les Parties conformément à l’article 28 du RGPD.",
    },
    {
      type: "h2",
      id: "article-i",
      text: "Article I – Définitions",
    },
    {
      type: "p",
      text: "Chacun des termes contractuels définis au sein des Conditions Générales d’Utilisation de la plateforme MENAO (ci-après les « CGU ») sont réputés avoir la même signification dans le cadre des présentes, sauf contradiction avec les définitions ci-après répertoriées qui prévaudront.",
    },
    {
      type: "p",
      text: "La DÉCLARATION désigne le présent document, qui expose les conditions et modalités de collecte, d’utilisation, de conservation et de partage des données à caractère personnel traitées par MENAO FRANCE dans le cadre de ses relations avec les PROFESSIONNELS.",
    },
    {
      type: "p",
      text: "Les Données à caractère personnel désignent toute information se rapportant à une personne physique identifiée ou identifiable, directement ou indirectement, au sens du RGPD.",
    },
    {
      type: "p",
      text: "Le Traitement de Données à caractère personnel désigne toute opération, ou ensemble d’opérations, portant sur de telles Données à caractère personnel, quel que soit le procédé utilisé (collecte, enregistrement, organisation, conservation, adaptation, modification, extraction, consultation, utilisation, communication par transmission diffusion ou toute autre forme de mise à disposition, rapprochement ou interconnexion, verrouillage, effacement ou destruction,...) au sens du RGPD.",
    },
    {
      type: "p",
      text: "Le Responsable de traitement désigne la personne physique ou morale qui détermine les finalités et les moyens du traitement de données à caractère personnel.",
    },
    {
      type: "p",
      text: "La Personne concernée désigne toute personne physique dont les données à caractère personnel font l’objet d’un traitement, notamment le PROFESSIONNEL lorsqu’il exerce en son nom propre, ainsi que les représentants légaux, salariés, collaborateurs et préposés des PROFESSIONNELS.",
    },
    {
      type: "h2",
      id: "article-ii",
      text: "Article II – Domaine d’application",
    },
    {
      type: "p",
      text: "La présente DÉCLARATION s’applique aux traitements de données à caractère personnel réalisés par MENAO FRANCE dans le cadre de la création et de la gestion du compte du PROFESSIONNEL, de la souscription et de l’exécution du CONTRAT, ainsi que de l’utilisation des Services et fonctionnalités de la PLATEFORME MENAO FRANCE.",
    },
    {
      type: "p",
      text: "MENAO FRANCE se réserve le droit de modifier la présente DÉCLARATION en tant que de besoin, notamment en fonction de l’évolution des services proposés, de ses pratiques de traitement ou de la réglementation applicable.",
    },
    {
      type: "p",
      text: "Toute nouvelle version sera portée à la connaissance des PROFESSIONNELS par tout moyen approprié, notamment par l’intermédiaire de la PLATEFORME ou par courrier électronique.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL est invité à consulter régulièrement la présente DÉCLARATION afin de prendre connaissance des éventuelles modifications apportées.",
    },
    {
      type: "p",
      text: "Lorsque les modifications apportées affectent substantiellement les modalités de traitement des données à caractère personnel ou les droits des personnes concernées, MENAO FRANCE en informera les personnes concernées par un moyen approprié.",
    },
    {
      type: "h2",
      id: "article-iii",
      text: "Article III – Collecte et traitement des données à caractère personnel des professionnels",
    },
    {
      type: "h3",
      text: "3.1 Informations collectées",
    },
    {
      type: "p",
      text: "Dans le cadre de l’accès et de l’utilisation de la PLATEFORME, MENAO FRANCE est susceptible de collecter et de traiter les catégories de données à caractère personnel suivantes :",
    },
    {
      type: "h3",
      text: "Concernant le PROFESSIONNEL et son représentant légal",
    },
    {
      type: "list",
      items: [
        "son nom et son prénom ;",
        "sa dénomination sociale ou son nom commercial, le cas échéant ;",
        "sa qualité et sa fonction au sein de la structure professionnelle ;",
        "son adresse postale ou l’adresse de son établissement professionnel ;",
        "son adresse personnelle et sa date de naissance, lorsqu’elles sont nécessaires à la vérification de son identité ou à l’ouverture et à la gestion de son compte de paiement auprès du prestataire concerné ;",
        "son numéro de téléphone ;",
        "son adresse électronique ;",
        "son numéro SIRET et, le cas échéant, son numéro SIREN ;",
        "les informations relatives à son activité professionnelle ;",
        "les qualifications, certifications, habilitations et références professionnelles communiquées ;",
        "les informations figurant sur les justificatifs professionnels transmis, notamment l’extrait Kbis ou tout document équivalent ;",
        "les attestations de vigilance délivrées par l’URSSAF, lorsque celles-ci sont demandées, ainsi que les informations qu’elles contiennent ;",
        "les copies de pièces d’identité communiquées aux fins de vérification de l’identité du PROFESSIONNEL ou de son représentant légal ;",
        "les informations relatives aux assurances professionnelles, notamment les attestations de responsabilité civile professionnelle et d’assurance décennale, lorsque celles-ci sont requises ;",
        "les informations relatives à la vérification du dossier professionnel et aux résultats de cette vérification, notamment les éventuelles anomalies ou pièces manquantes relevées;",
        "les informations relatives au Score MENAO, à ses différentes composantes et à son évolution, notamment les données relatives aux avis clients, au badge « Assuré et vérifié », à l’expérience professionnelle, aux diplômes et qualifications, à la complétude du profil et à la réactivité du PROFESSIONNEL ;",
        "les photographies, logos, descriptions et autres éléments communiqués pour la création et la gestion de son profil professionnel sur la plateforme ;",
        "les informations relatives à sa zone géographique d’intervention ;",
        "l’adresse de l’établissement professionnel et, le cas échéant, les adresses ou secteurs géographiques déclarés pour déterminer la zone d’intervention du PROFESSIONNEL et proposer des mises en relation pertinentes ;",
        "les données relatives à son compte utilisateur, notamment ses identifiants de connexion et les données nécessaires à la sécurisation de son accès.",
      ],
    },
    {
      type: "p",
      text: "Les justificatifs professionnels et personnels transmis peuvent notamment contenir des données d’identification, des coordonnées, des informations relatives à la situation administrative et professionnelle du PROFESSIONNEL ainsi que, le cas échéant, des données relatives à son représentant légal.",
    },
    {
      type: "h3",
      text: "Concernant la souscription et la gestion de l’Abonnement",
    },
    {
      type: "list",
      items: [
        "les informations relatives à la formule d’abonnement souscrite ;",
        "les dates de souscription, de renouvellement, de suspension ou de résiliation de l’abonnement ;",
        "les informations relatives aux factures et aux règlements ;",
        "les données nécessaires au suivi des paiements ;",
        "les informations nécessaires à l’ouverture et à la gestion du compte de paiement du PROFESSIONNEL auprès de STRIPE, notamment la dénomination et les informations d’identification de l’entreprise, les coordonnées bancaires et l’IBAN du compte destiné à recevoir les paiements, ainsi que, pour le dirigeant ou représentant légal concerné, son nom, son prénom, sa date de naissance, son adresse personnelle et sa pièce d’identité ;",
        "les informations relatives aux vérifications d’identité et de conformité réalisées par le prestataire de paiement, ainsi que les éventuelles demandes de justificatifs complémentaires formulées par celui-ci ;",
        "les échanges intervenus avec MENAO FRANCE concernant la souscription et l’exécution du contrat.",
      ],
    },
    {
      type: "p",
      text: "Les données de paiement directement traitées par le prestataire de paiement, notamment les données complètes de carte bancaire, ne sont pas nécessairement accessibles à MENAO FRANCE. Les modalités précises de traitement dépendent du dispositif de paiement effectivement utilisé.",
    },
    {
      type: "p",
      text: "Les informations communiquées à STRIPE dans le cadre de l’ouverture et de la gestion du compte de paiement sont traitées par ce prestataire conformément à ses propres conditions et à ses obligations réglementaires. MENAO FRANCE peut être amenée à transmettre les informations nécessaires à cette ouverture et à ce fonctionnement, sans nécessairement avoir accès à l’intégralité des données bancaires ou des éléments de paiement traités directement par STRIPE.",
    },
    {
      type: "h3",
      text: "Concernant l’utilisation de la PLATEFORME",
    },
    {
      type: "list",
      items: [
        "les données relatives à la connexion et à la navigation sur la plateforme ;",
        "les informations relatives à l’utilisation des fonctionnalités proposées ;",
        "les données relatives aux demandes de mise en relation reçues et à leur suivi ;",
        "les échanges et communications intervenus par l’intermédiaire de la plateforme ;",
        "les informations relatives à l’utilisation des services de secrétariat téléphonique et d’envoi de SMS de rappel, lorsque ces fonctionnalités sont utilisées ;",
        "les données techniques nécessaires au fonctionnement et à la sécurisation de la plateforme, notamment l’adresse IP, les journaux de connexion et les données relatives au terminal utilisé ;",
        "lorsque le PROFESSIONNEL est une personne morale, certaines des informations précitées concernent son représentant légal, ses salariés ou ses collaborateurs utilisant la plateforme ou intervenant dans le cadre de la relation contractuelle ;",
        "les informations relatives aux demandes de rappel, aux formulaires de contact, aux inscriptions réalisées directement sur la PLATEFORME et aux réponses aux campagnes publicitaires de MENAO FRANCE.",
      ],
    },
    {
      type: "h3",
      text: "Concernant les échanges avec les conseillers commerciaux",
    },
    {
      type: "p",
      text: "Dans le cadre du suivi des inscriptions, de la prospection commerciale et de l’accompagnement des PROFESSIONNELS, MENAO FRANCE peut également collecter et traiter :",
    },
    {
      type: "list",
      items: [
        "les informations relatives à l’origine de la prise de contact ou de l’inscription, notamment l’inscription réalisée directement sur la PLATEFORME, la réponse à une publicité, la demande de rappel ou l’intervention d’un conseiller commercial ;",
        "les informations relatives au conseiller commercial chargé du suivi du PROFESSIONNEL et au secteur géographique concerné ;",
        "les comptes rendus d’appels, les échanges commerciaux, les demandes de rappel et les informations relatives à l’avancement du dossier d’inscription ;",
        "les informations nécessaires au suivi de la relation commerciale et à l’accompagnement du PROFESSIONNEL dans ses démarches d’inscription et de souscription.",
      ],
    },
    {
      type: "h3",
      text: "Concernant les fonctionnalités d’assistance téléphonique",
    },
    {
      type: "list",
      items: [
        "les informations relatives aux appels entrants et sortants traités par le service de secrétariat téléphonique ;",
        "les transcriptions textuelles et, le cas échéant, les résumés des appels traités par le service d’assistance téléphonique « Manon » ;",
        "le flux audio des appels peut être traité de manière temporaire aux seules fins de permettre leur transcription, étant précisé qu’aucun enregistrement audio des appels n’est conservé par MENAO FRANCE ;",
        "les informations nécessaires à l’envoi de SMS ou de messages de rappel.",
      ],
    },
    {
      type: "h3",
      text: "Concernant les données utilisées pour le classement et le Score MENAO",
    },
    {
      type: "p",
      text: "MENAO FRANCE collecte et traite également les informations nécessaires à l’établissement du Score MENAO et au classement des PROFESSIONNELS, notamment :",
    },
    {
      type: "list",
      items: [
        "les avis et évaluations publiés par les particuliers ;",
        "les informations relatives aux justificatifs d’assurance et à leur vérification, nécessaires à l’attribution éventuelle du badge « Assuré et vérifié » ;",
        "les informations relatives à l’expérience professionnelle, aux diplômes et aux qualifications communiquées ;",
        "les informations relatives à la complétude de la fiche professionnelle ;",
        "les informations relatives à la réactivité du PROFESSIONNEL dans le traitement des demandes de mise en relation ;",
        "les informations relatives à la proximité géographique et à la disponibilité déclarée du PROFESSIONNEL, utilisées pour déterminer la pertinence des propositions de mise en relation.",
      ],
    },
    {
      type: "p",
      text: "Certaines données sont nécessaires à la création du Compte Utilisateur, à la vérification des informations professionnelles, à la souscription de l’Abonnement ou à l’accès aux services proposés.",
    },
    {
      type: "p",
      text: "À défaut de communication de ces données, MENAO FRANCE peut se trouver dans l’impossibilité de créer le Compte Utilisateur du PROFESSIONNEL, de vérifier son inscription ou de lui permettre d’accéder à tout ou partie des Services.",
    },
    {
      type: "p",
      text: "Les autres données sont facultatives, sauf indication contraire lors de leur collecte.",
    },
    {
      type: "p",
      text: "Lorsque des données sont collectées directement auprès de la Personne concernée, leur caractère obligatoire ou facultatif ainsi que les conséquences éventuelles de leur non-communication sont précisés au moment de leur collecte, lorsque cela est nécessaire.",
    },
    {
      type: "h3",
      text: "3.2 Durée de conservation",
    },
    {
      type: "p",
      text: "Les données à caractère personnel sont conservées pendant une durée n’excédant pas celle nécessaire aux finalités pour lesquelles elles sont collectées et traitées, sous réserve des obligations légales de conservation et de la nécessité de préserver certains éléments à des fins probatoires.",
    },
    {
      type: "p",
      text: "Les durées de conservation sont déterminées en fonction de la nature des données, de la finalité du traitement et des obligations légales applicables.",
    },
    {
      type: "p",
      text: "À ce titre :",
    },
    {
      type: "list",
      items: [
        "les données relatives à la gestion du compte et à l’exécution du CONTRAT sont conservées pendant la durée de la relation contractuelle, puis, lorsque cela est nécessaire, archivées pendant les délais de prescription applicables afin de permettre à MENAO FRANCE d’assurer la défense de ses droits ;",
        "les données relatives à la facturation et aux pièces comptables sont conservées pendant la durée légale applicable aux documents comptables, notamment DIX (10) ans à compter de la clôture de l’exercice concerné pour les pièces justificatives comptables soumises à cette obligation ;",
        "les données relatives aux demandes d’assistance, aux réclamations et aux éventuels litiges sont conservées pendant le temps nécessaire à leur traitement, puis, le cas échéant, pendant la durée de prescription applicable ;",
        "les données relatives à la prospection commerciale sont conservées pendant la durée nécessaire à la gestion de la relation commerciale et, en principe, pendant une durée maximale de TROIS (3) ans à compter du dernier contact émanant du PROFESSIONNEL ou de la fin de la relation commerciale, sous réserve des règles applicables à la prospection concernée ;",
        "les données techniques et journaux de connexion sont conservés pendant une durée proportionnée aux finalités de sécurité, de prévention des incidents et de diagnostic technique ;",
        "les données relatives aux cookies et autres traceurs sont conservées conformément aux durées précisées dans la [politique de cookies de MENAO](/cookies) FRANCE ;",
        "les justificatifs professionnels et les pièces d’identité sont conservés pendant la durée nécessaire à la vérification du dossier et à la gestion de la relation avec le PROFESSIONNEL, puis, lorsque leur conservation est nécessaire, pendant les délais applicables à la défense des droits de MENAO FRANCE ou au respect de ses obligations légales ;",
        "les données transmises à Stripe dans le cadre de l’ouverture et de la gestion du compte de paiement sont conservées selon les durées applicables au prestataire de paiement, sans préjudice des données et justificatifs que MENAO FRANCE est elle-même tenue de conserver ;",
        "les données relatives au suivi commercial et aux demandes de rappel sont conservées pendant la durée nécessaire au traitement de la demande et à la gestion de la relation commerciale, puis, le cas échéant, pendant la durée de conservation applicable à la prospection commerciale ;",
        "les transcriptions textuelles des appels traités par le service d’assistance téléphonique « Manon » sont conservées pendant une durée maximale de DOUZE (12) mois à compter de l’appel, afin d’assurer le suivi des demandes, la traçabilité des échanges et le traitement d’éventuelles réclamations. À l’issue de cette durée, elles sont supprimées ou anonymisées, sauf nécessité d’un archivage intermédiaire pour la constatation, l’exercice ou la défense de droits en justice. Aucun enregistrement audio des appels n’est conservé par MENAO FRANCE ;",
        "les données utilisées pour le calcul du Score MENAO sont conservées pendant la durée nécessaire à l’établissement, à l’actualisation et à la justification du score et du classement du PROFESSIONNEL, sous réserve des durées applicables aux avis et aux justificatifs correspondants.",
      ],
    },
    {
      type: "p",
      text: "À l’issue des durées applicables, les données sont supprimées ou anonymisées. Elles peuvent toutefois faire l’objet d’un archivage intermédiaire lorsque leur conservation est nécessaire au respect d’une obligation légale ou réglementaire ou à la constatation, à l’exercice ou à la défense de droits en justice.",
    },
    {
      type: "p",
      text: "Les données archivées ne sont alors accessibles qu’aux personnes habilitées et ne sont utilisées qu’aux fins justifiant leur conservation.",
    },
    {
      type: "h3",
      text: "3.3 Finalités et fondements des traitements réalisés",
    },
    {
      type: "p",
      text: "MENAO FRANCE collecte et traite les données à caractère personnel des PROFESSIONNELS pour les finalités suivantes :",
    },
    {
      type: "list",
      items: [
        "la création, l’administration et la gestion du compte du PROFESSIONNEL ;",
        "la collecte et la vérification des informations et justificatifs professionnels communiqués, notamment les extraits Kbis ou documents équivalents, les attestations d’assurance, les attestations URSSAF et les pièces d’identité ;",
        "la vérification de l’identité du PROFESSIONNEL ou de son représentant légal, notamment dans le cadre de l’ouverture et de la gestion du compte de paiement auprès de Stripe ;",
        "l’exécution des Services conclus avec le PROFESSIONNEL, comme stipulées aux CONTRAT d’adhésion et aux CGU ;",
        "la transmission au PROFESSIONNEL, le cas échéant, des renseignements sur les Services par courriel, SMS ou tout autre moyen de communication, dans les limites de l’autorisation que le PROFESSIONNEL lui aura donné ;",
        "l’amélioration de la qualité des Services ;",
        "le contrôle du respect des conditions d’inscription, des conditions d’utilisation de la PLATEFORME et des engagements souscrits par le PROFESSIONNEL ;",
        "s’assurer du respect de (i) la législation applicable, (ii) de l’utilisation normale des Services et (iii) de la présente DÉCLARATION ;",
        "la transmission au PROFESSIONNEL, conformément aux dispositions légales applicables et avec son accord lorsque la législation l’exige, des messages marketing, publicitaires et promotionnels, d’invitation à des événements et des informations relatives à l’utilisation des Services ;",
        "procéder au référencement du PROFESSIONNEL sur des bases de Données à caractère personnel internes ;",
        "pour permettre la navigation sur la PLATEFORME ;",
        "pour prévenir et lutter contre la fraude informatique (spamming, hacking…), le matériel informatique utilisé pour la navigation, l’adresse IP, le mot de passe (hashé) ;",
        "pour améliorer la navigation sur le Site : Données à caractère personnel de connexion et d’utilisation ;",
        "pour mener des enquêtes de satisfaction facultatives ;",
        "assurer le suivi des inscriptions et des demandes de rappel par les équipes de MENAO FRANCE et les conseillers commerciaux intervenant dans le secteur géographique concerné ;",
        "permettre aux conseillers commerciaux habilités d’accéder aux informations nécessaires au suivi des PROFESSIONNELS, y compris lorsque ceux-ci se sont inscrits directement sur la PLATEFORME, ont été orientés vers MENAO FRANCE par une publicité ou ont sollicité un rappel, sans avoir utilisé de code de rattachement commercial ;",
        "calculer, actualiser et exploiter le Score MENAO, notamment à partir des avis clients, des justificatifs professionnels, de l’expérience, des qualifications, de la complétude du profil et de la réactivité du PROFESSIONNEL ;",
        "déterminer le classement et les propositions de mise en relation des PROFESSIONNELS en fonction des critères présentés dans les CGU et les documents contractuels applicables;",
        "utiliser des outils d’intelligence artificielle afin de faciliter la lecture, l’extraction et l’analyse des informations contenues dans les justificatifs transmis par le PROFESSIONNEL, notamment les extraits Kbis, les attestations d’assurance, les pièces d’identité et les informations relatives à la date de naissance du dirigeant ou représentant légal ;",
        "permettre à l’équipe de MENAO FRANCE de contrôler les informations extraites ou analysées par les outils d’intelligence artificielle et de procéder à la validation humaine du dossier professionnel ;",
        "assurer le fonctionnement des services de secrétariat téléphonique, de transcription et d’envoi de SMS, lorsque ces fonctionnalités sont utilisées ;",
        "permettre la transcription écrite des appels traités par le service d’assistance téléphonique « Manon », afin d’assurer le suivi des demandes, la traçabilité des échanges et le traitement des éventuelles réclamations, ainsi que la conservation temporaire de ces transcriptions pendant une durée maximale de DOUZE (12) mois.",
      ],
    },
    {
      type: "p",
      text: "Les traitements précités reposent, selon leur finalité, sur l’un ou plusieurs des fondements juridiques suivants :",
    },
    {
      type: "list",
      items: [
        "l’exécution du contrat conclu entre MENAO FRANCE et le PROFESSIONNEL ou l’exécution de mesures précontractuelles prises à la demande de ce dernier ;",
        "le respect des obligations légales et réglementaires auxquelles MENAO FRANCE est soumise ;",
        "l’intérêt légitime de MENAO FRANCE, notamment pour assurer la sécurité de la PLATEFORME, prévenir les fraudes, améliorer ses services et gérer ses relations commerciales, sous réserve de ne pas porter atteinte aux droits et libertés des personnes concernées ;",
        "le consentement de la personne concernée lorsque celui-ci est requis par la réglementation applicable.",
      ],
    },
    {
      type: "p",
      text: "Les traitements réalisés dans le cadre de la vérification des informations professionnelles, de l’établissement du Score MENAO, du classement des PROFESSIONNELS et du suivi commercial peuvent notamment reposer sur l’exécution du CONTRAT ou sur l’intérêt légitime de MENAO FRANCE, selon leur finalité précise.",
    },
    {
      type: "p",
      text: "Les traitements nécessaires à l’ouverture et à la gestion du compte de paiement auprès de STRIPE peuvent également être réalisés afin de satisfaire aux obligations légales et réglementaires applicables au prestataire de paiement.",
    },
    {
      type: "p",
      text: "Lorsque le traitement repose sur le consentement, la personne concernée peut retirer celui-ci à tout moment, sans que ce retrait ne remette en cause la licéité des traitements réalisés antérieurement.",
    },
    {
      type: "h3",
      text: "3.4 Destinataires et causes de transmission des Données à caractère personnel recueillies",
    },
    {
      type: "p",
      text: "MENAO FRANCE traite les données à caractère personnel des PROFESSIONNELS par l’intermédiaire de son représentant légal et, le cas échéant, de ses salariés, collaborateurs et prestataires habilités, soumis à une obligation de confidentialité et tenus de respecter les obligations applicables en matière de protection des données à caractère personnel.",
    },
    {
      type: "p",
      text: "Dans le cadre de la fourniture des services, certaines données peuvent être communiquées, dans la limite de ce qui est nécessaire à la réalisation des finalités poursuivies, aux destinataires suivants :",
    },
    {
      type: "list",
      items: [
        "les personnes habilitées de MENAO FRANCE, notamment son représentant légal, ses salariés et collaborateurs ;",
        "les prestataires techniques intervenant dans le fonctionnement, l’hébergement, la maintenance et la sécurisation de la PLATEFORME ;",
        "les prestataires chargés de la gestion des communications électroniques, notamment les services de messagerie, de téléphonie et d’envoi de SMS, lorsque ces services sont utilisés ;",
        "STRIPE, en qualité de prestataire de paiement, pour l’ouverture, la vérification et la gestion du compte de paiement du PROFESSIONNEL, notamment pour la transmission des données relatives à l’entreprise, de la date de naissance du dirigeant ou représentant légal, de son adresse personnelle, de l’IBAN du compte bancaire concerné et de sa pièce d’identité ;",
        "les prestataires intervenant dans la gestion administrative, comptable ou juridique de MENAO FRANCE ;",
        "les Particuliers utilisant la PLATEFORME, dans la mesure où certaines informations professionnelles sont nécessaires à la présentation du PROFESSIONNEL et à la mise en relation ;",
        "les agents commerciaux de MENAO FRANCE, lorsque le PROFESSIONNEL s’inscrit avec leur code : nom de l’entreprise, avancement du dossier, date de fin de la période gratuite, prénom et numéro de téléphone portable du PROFESSIONNEL, à l’exclusion de ses documents, paiements et échanges avec ses clients ;",
        "les autorités administratives ou judiciaires, lorsque la communication des données est exigée par une obligation légale ou une décision de justice.",
      ],
    },
    {
      type: "p",
      text: "L’accès des conseillers commerciaux aux données du PROFESSIONNEL ne dépend pas exclusivement de l’utilisation d’un code de rattachement lors de l’inscription. Un conseiller du secteur concerné peut également accéder aux informations nécessaires au suivi du dossier lorsque le PROFESSIONNEL s’inscrit directement sur la PLATEFORME, provient d’une campagne publicitaire ou sollicite un rappel auprès de MENAO FRANCE.",
    },
    {
      type: "p",
      text: "Cet accès est réservé aux conseillers habilités et doit être limité aux informations nécessaires à leurs missions de suivi et d’accompagnement commercial. Il peut notamment porter sur les coordonnées du PROFESSIONNEL, les informations relatives à son entreprise et l’état d’avancement de son inscription, dans la limite des habilitations accordées.",
    },
    {
      type: "p",
      text: "Les données bancaires et les éléments d’identification transmis directement à STRIPE ne sont pas accessibles aux conseillers commerciaux.",
    },
    {
      type: "p",
      text: "Les documents professionnels, les informations de paiement et les échanges entre le PROFESSIONNEL et ses clients ne sont pas communiqués aux conseillers commerciaux.",
    },
    {
      type: "p",
      text: "Les prestataires auxquels MENAO FRANCE fait appel n’ont accès qu’aux données nécessaires à l’exécution des missions qui leur sont confiées et doivent présenter les garanties requises en matière de protection des données à caractère personnel.",
    },
    {
      type: "p",
      text: "Dans le cadre du service d’assistance téléphonique « Manon », le flux audio de l’appel peut être traité temporairement par les prestataires techniques concernés afin de permettre la transcription de l’échange. MENAO FRANCE ne conserve pas les enregistrements audio : seule la transcription textuelle est conservée, dans les conditions et pour la durée précisées à l’article 3.2. L’accès à ces transcriptions est réservé aux personnes habilitées et aux prestataires qui en ont besoin pour assurer le fonctionnement du service.",
    },
    {
      type: "p",
      text: "Les principaux prestataires techniques actuellement identifiés par MENAO FRANCE sont notamment les suivants :",
    },
    {
      type: "list",
      items: [
        "Supabase : base de données et stockage de documents ;",
        "Cloudflare : services techniques, de sécurité et, le cas échéant, d’hébergement ou de diffusion de la PLATEFORME ;",
        "Stripe : paiement et vérification des informations nécessaires à la gestion des paiements;",
        "DocuSeal : signature électronique ;",
        "Anthropic : outils et services d’intelligence artificielle ;",
        "Mistral AI : transcription vocale ;",
        "Vapi et Daily : fonctionnalités d’assistance téléphonique et de communication ;",
        "Resend et Brevo : gestion des courriers électroniques et des SMS ;",
        "Twilio, ElevenLabs et Soniox : numéros de téléphone, voix et transcription des appels ;",
        "SUPER PDP : factures électroniques ;",
        "Umami : mesure d’audience sans cookie ;",
        "Sentry : suivi des pannes ;",
        "Expo : notifications de l’application ;",
        "Google et Apple : connexion au compte, lorsque l’utilisateur la choisit ;",
        "IGN : fonds de carte.",
      ],
    },
    {
      type: "p",
      text: "Cette liste est susceptible d’évoluer en fonction des prestataires effectivement utilisés par MENAO FRANCE. La liste actualisée des prestataires et les informations relatives à leurs interventions sont accessibles depuis la PLATEFORME ou peuvent être obtenues sur demande à l’adresse contact@menao.fr",
    },
    {
      type: "p",
      text: "Les données à caractère personnel ne sont pas vendues à des tiers.",
    },
    {
      type: "p",
      text: "Dans l’hypothèse où MENAO FRANCE ferait l’objet d’une opération de restructuration, de fusion, de cession ou de transfert de son activité, certaines données pourraient être communiquées à l’entité concernée, dans le respect de la réglementation applicable et sous réserve de la mise en place des garanties nécessaires à leur protection.",
    },
    {
      type: "h3",
      text: "3.5 Transfert des Données à caractère personnel",
    },
    {
      type: "p",
      text: "Les données sont hébergées par le prestataire Supabase dans l’Union européenne (Irlande).",
    },
    {
      type: "p",
      text: "Certains prestataires de MENAO FRANCE sont établis aux États-Unis, notamment pour le paiement, les outils d’intelligence artificielle, l’assistante téléphonique et l’envoi de courriers électroniques.",
    },
    {
      type: "p",
      text: "Ces transferts sont encadrés par les garanties prévues par le RGPD, selon la SOCIÉTÉ : clauses contractuelles types adoptées par la Commission européenne ou cadre de protection des données entre l’Union européenne et les États-Unis.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL peut en obtenir le détail à l’adresse contact@menao.fr.",
    },
    {
      type: "h3",
      text: "3.6 Cookies et autres traceurs",
    },
    {
      type: "p",
      text: "La PLATEFORME MENAO utilise uniquement des cookies et traceurs nécessaires à son fonctionnement, ainsi qu’une mesure d’audience sans cookie.",
    },
    {
      type: "p",
      text: "Les cookies et traceurs sont soumis aux règles applicables en matière de protection des données personnelles et de confidentialité des terminaux.",
    },
    {
      type: "p",
      text: "Les traceurs strictement nécessaires au fonctionnement de la plateforme peuvent être déposés sans consentement préalable, dans les conditions prévues par la réglementation applicable.",
    },
    {
      type: "p",
      text: "Pour obtenir davantage d’informations sur les catégories de cookies utilisées, leurs finalités et leur durée de conservation, le PROFESSIONNEL est invité à consulter la [politique de cookies de MENAO](/cookies), accessible depuis la PLATEFORME.",
    },
    {
      type: "h3",
      text: "3.7 Utilisation de fonctionnalité reposant sur l’intelligence artificielle",
    },
    {
      type: "p",
      text: "Certaines fonctionnalités de la PLATEFORME peuvent, le cas échéant, reposer sur des technologies d’intelligence artificielle, notamment afin de faciliter la compréhension des demandes de travaux, l’assistance aux PROFESSIONNELS, le traitement de messages ou la transcription de contenus vocaux.",
    },
    {
      type: "p",
      text: "Dans ce cadre, certaines données communiquées par le PROFESSIONNEL peuvent être traitées par des outils ou prestataires spécialisés afin de permettre le fonctionnement de ces fonctionnalités.",
    },
    {
      type: "p",
      text: "Les données susceptibles d’être traitées dépendent de la fonctionnalité utilisée et peuvent notamment comprendre des textes, des messages, des documents transmis, des informations relatives aux projets de travaux ou des données vocales.",
    },
    {
      type: "p",
      text: "S’agissant du service d’assistance téléphonique « Manon », les appels sont retranscrits sous forme de texte. Le flux audio est traité temporairement aux seules fins de produire cette transcription, mais aucun enregistrement audio n’est conservé par MENAO FRANCE. La transcription textuelle est conservée pendant une durée maximale de DOUZE (12) mois à compter de l’appel, afin de permettre le suivi des demandes, la traçabilité des échanges et le traitement d’éventuelles réclamations.",
    },
    {
      type: "p",
      text: "Les personnes appelant le service « Manon » sont informées de cette transcription et de ses modalités de conservation avant le début de l’échange, notamment au moyen d’un message vocal d’information.",
    },
    {
      type: "p",
      text: "En particulier, dans le cadre de la constitution et de la vérification du dossier professionnel, des outils d’intelligence artificielle peuvent être utilisés afin de lire, analyser et extraire des informations figurant dans les justificatifs transmis par le PROFESSIONNEL, notamment :",
    },
    {
      type: "list",
      items: [
        "les extraits Kbis ou documents équivalents ;",
        "les attestations d’assurance professionnelle et d’assurance décennale ;",
        "les attestations de vigilance délivrées par l’URSSAF ;",
        "les pièces d’identité du dirigeant ou du représentant légal ;",
        "les informations relatives à la date de naissance du dirigeant ou du représentant légal ;",
        "plus généralement, les justificatifs nécessaires à la vérification de l’identité et de la situation professionnelle du PROFESSIONNEL.",
      ],
    },
    {
      type: "p",
      text: "Ces outils ont pour fonction de faciliter la lecture des documents, l’extraction des informations utiles et la détection d’éventuelles pièces manquantes ou incohérences.",
    },
    {
      type: "p",
      text: "Les résultats de cette analyse automatisée sont ensuite contrôlés par l’équipe de MENAO FRANCE, qui procède à la vérification des informations et à la validation du dossier professionnel. La décision de validation du dossier n’est donc pas prise exclusivement sur le fondement d’un traitement automatisé.",
    },
    {
      type: "p",
      text: "La SOCIÉTÉ veille à ce que les données transmises à ces outils soient limitées à celles nécessaires à la fonctionnalité concernée et à ce que les prestataires intervenant dans ce cadre soient soumis aux obligations applicables en matière de protection des données personnelles.",
    },
    {
      type: "p",
      text: "Les résultats générés par ces outils sont susceptibles de comporter des erreurs ou des approximations et ne constituent pas, à eux seuls, une validation technique, juridique ou professionnelle des informations traitées. Le PROFESSIONNEL demeure tenu de vérifier les résultats avant toute utilisation ou communication à un tiers.",
    },
    {
      type: "p",
      text: "Les données transmises aux prestataires d’intelligence artificielle ne peuvent être utilisées par ceux-ci à des fins étrangères à la fourniture du service concerné, notamment pour l’entraînement de leurs modèles, que si un tel usage est effectivement prévu, juridiquement encadré et porté à la connaissance des personnes concernées conformément à la réglementation applicable.",
    },
    {
      type: "p",
      text: "Les justificatifs transmis peuvent contenir des informations personnelles relatives au dirigeant ou au représentant légal du PROFESSIONNEL. Le PROFESSIONNEL s’engage à ne transmettre que les documents nécessaires à la vérification de son dossier et à informer les personnes concernées lorsque cela est requis.",
    },
    {
      type: "p",
      text: "Lorsque l’utilisation d’une fonctionnalité repose sur le consentement du PROFESSIONNEL, celui-ci est recueilli préalablement à sa mise en œuvre et peut être retiré dans les conditions prévues par la présente DÉCLARATION.",
    },
    {
      type: "h3",
      text: "3.8 Droit de l’Utilisateur sur ses Données à caractère personnel",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL dispose du droit d’obtenir une copie des Données à caractère personnel le concernant détenues par la SOCIÉTÉ. Pour ce faire, il lui appartient de (i) soit lui adresser sa demande par un courriel à l’adresse suivante : contact@menao.fr cas échéant, (ii), soit lui adresser sa demande par lettre transmise au siège de la MENAO FRANCE : C/o Flex-O Nice Aéroport, Air Promenade, 470 Promenade des Anglais, 06200 NICE.",
    },
    {
      type: "p",
      text: "La SOCIÉTÉ s’efforcera de donner suite à la demande du PROFESSIONNEL dans un délai raisonnable et, en tout état de cause, dans les délais fixés par la loi.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL dispose également de la possibilité d’accéder aux Données à caractère personnel détenues par la SOCIÉTÉ afin de lui demander de rectifier, modifier ou effacer toute information incorrecte.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL dispose du droit à s’opposer ou de limiter les traitements de ses Données à caractère personnel.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL dispose, le cas échéant, du droit d’introduire une réclamation auprès de l’autorité de contrôle compétente (la CNIL) ou d’obtenir réparation auprès des tribunaux compétents s’il considère que la SOCIÉTÉ n’a pas respecté ses droits.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL dispose également du droit à la portabilité de ses Données à caractère personnel, c’est-à-dire au droit de recevoir les Données à caractère personnel fournies à la SOCIÉTÉ dans un format structuré, couramment utilisé et lisible par la machine et le droit de transmettre ces Données à caractère personnel à un autre responsable du traitement.",
    },
    {
      type: "p",
      text: "Enfin, le PROFESSIONNEL, son représentant légal, ses employés ou ses collaborateurs, qui sont en contact avec la SOCIÉTÉ dispose, le cas échéant, également du droit de définir des directives relatives au sort de ses Données à caractère personnel après sa mort.",
    },
    {
      type: "p",
      text: "En cas d’insatisfaction, le PROFESSIONNEL dispose du droit d’adresser une réclamation auprès de l’autorité compétente en la matière, à savoir : Commission Nationale de l’Informatique et des Libertés (CNIL) - 3 Place de Fontenoy - TSA 80715 - 75334 PARIS CEDEX 07 Tél : 01.53.73.22.22",
    },
  ],
};
