import type { LegalDocument } from "./types";

/**
 * Conditions générales d’utilisation acceptées par les professionnels à l’inscription.
 * Texte du cabinet d’avocats AB-Juris (F-380, ADR 0550), repris mot pour mot : ne pas le modifier ici.
 */
export const cguProfessionnels: LegalDocument = {
  title: "Conditions générales d’utilisation des professionnels",
  intro: "Les règles d’utilisation de la plateforme MENAO par les professionnels du bâtiment.",
  updatedAt: "2026-12-26",
  blocks: [
    {
      type: "h2",
      id: "preambule",
      text: "Préambule",
    },
    {
      type: "p",
      text: "La société MENAO FRANCE société par actions simplifiée au capital de 1 000 euros, dont le siège social est situé C/o Flex-O Nice Aéroport, Air Promenade, 470 Promenade des Anglais, 06200 NICE, immatriculée au Registre du Commerce et des Sociétés de NICE sous le numéro 134 197 516, prise en la personne de son représentant légal (ci-après désignée « la SOCIÉTÉ » ou « MENAO FRANCE ») édite une Application mobile disponible sur smartphone, tablette ainsi que d’un site internet accessible à l’adresse https://menao.fr/ (ci-après désignée la « PLATEFORME »).",
    },
    {
      type: "p",
      text: "La PLATEFORME a pour objet de faciliter la mise en relation entre des particuliers ayant des projets de travaux et des professionnels exerçant dans le secteur du bâtiment.",
    },
    {
      type: "p",
      text: "Elle permet notamment aux particuliers de présenter leurs projets de travaux et de rechercher des professionnels susceptibles de les réaliser. Elle met également à la disposition des professionnels inscrits différents outils et fonctionnalités destinés à faciliter leur activité, notamment la réception et la gestion des demandes de travaux, la préparation des devis, la facturation, la signature électronique, le paiement en ligne et le suivi des chantiers.",
    },
    {
      type: "p",
      text: "Selon la formule d’abonnement souscrite, le professionnel peut également bénéficier d’outils d’assistance à la préparation de ses devis, notamment à partir de bibliothèques de prix, de données fournisseurs ou de documents techniques transmis par ses soins.",
    },
    {
      type: "p",
      text: "Les présentes Conditions Générales d’Utilisation (ci-après les « CGU ») ont pour objet de définir les conditions et modalités d’accès et d’utilisation de la PLATEFORME par les professionnels inscrits.",
    },
    {
      type: "p",
      text: "L’utilisation de la PLATEFORME est également soumise au contrat d’adhésion et d’abonnement conclu entre MENAO FRANCE et le professionnel concerné (ci-après le « CONTRAT »), ainsi qu’à ses éventuelles annexes.",
    },
    {
      type: "p",
      text: "MENAO FRANCE intervient exclusivement en qualité d’intermédiaire de mise en relation et de fournisseur de services numériques. Elle ne réalise aucune prestation de travaux, n’intervient pas dans la conduite des chantiers et n’est pas partie aux contrats conclus entre les professionnels et les particuliers.",
    },
    {
      type: "p",
      text: "Le professionnel conserve son entière indépendance dans l’exercice de son activité, notamment dans le choix des demandes de travaux qu’il accepte, l’établissement de ses devis, la fixation de ses prix, l’organisation de ses interventions et l’exécution des travaux qui lui sont confiés.",
    },
    {
      type: "p",
      text: "En poursuivant sur la PLATEFORME, le PROFESSIONNEL reconnaît avoir pris connaissance des présentes Conditions Générales d’Utilisation et déclare expressément les accepter sans réserve.",
    },
    {
      type: "p",
      text: "Contacts :",
    },
    {
      type: "list",
      items: [
        "Adresse électronique : contact@menao.fr",
        "Le directeur de la publication et responsable de la rédaction est Monsieur Mickaël LAMARE.",
      ],
    },
    {
      type: "p",
      text: "Hébergeur : Cloudflare",
    },
    {
      type: "h2",
      id: "article-i",
      text: "Article I – Définitions",
    },
    {
      type: "p",
      text: "Pour l’application des présentes CGU, les termes ci-dessous auront la signification suivante :",
    },
    {
      type: "list",
      items: [
        "**« Avis »** : désigne toute appréciation, évaluation ou tout commentaire publié par un Particulier ou un PROFESSIONNEL sur la PLATEFORME à la suite d’une mise en relation ou de travaux réalisés par l’intermédiaire de la PLATEFORME.",
        "**« CGU »** : désigne les présentes Conditions Générales d’Utilisation de la PLATEFORME MENAO ainsi que leurs éventuelles annexes.",
        "**« Classement »** : désigne l’ordre de présentation des PROFESSIONNELS dans les résultats de recherche de la PLATEFORME, déterminé selon plusieurs paramètres successifs, notamment la proximité géographique, la disponibilité, le caractère local du PROFESSIONNEL, le nombre de demandes reçues pendant sa période gratuite, le Score MENAO, dans les conditions détaillées en annexe 5.",
        "**« Coordonnées »** : désigne les informations permettant d’identifier ou de contacter le PROFESSIONNEL, communiquées lors de la création du Compte Utilisateur.",
        "**« Compte Utilisateur »** : désigne l’espace personnel créé par le PROFESSIONNEL sur la PLATEFORME afin d’accéder aux Services.",
        "**« Contenus »** : désigne l’ensemble des éléments textuels, graphiques, photographiques, audiovisuels ou autres accessibles sur la PLATEFORME, qu’ils soient publiés par la SOCIÉTÉ, un Particulier ou un PROFESSIONNEL.",
        "**« Contrat »** : désigne le contrat d’adhésion et d’abonnement conclu entre MENAO FRANCE et le PROFESSIONNEL, ainsi que ses annexes éventuelles, définissant notamment les conditions commerciales, financières et contractuelles de leur relation.",
        "**« Demande de travaux »** : désigne toute demande formulée par un Particulier sur la PLATEFORME, décrivant un projet de travaux et susceptible d’être transmise au PROFESSIONNEL en fonction de son activité, de ses métiers, de sa zone d’intervention et des critères de correspondance applicables.",
        "**« Données »** : désigne l’ensemble des informations, textuelles ou non, transmises et/ou publiées sur la PLATEFORME par un Particulier ou un PROFESSIONNEL.",
        "**« Fiche professionnelle »** : désigne la page de présentation d’un PROFESSIONNEL publiée sur la PLATEFORME et accessible aux Particuliers, regroupant notamment les informations relatives à son identité, à son activité, à ses métiers et spécialités, à sa zone géographique d’intervention, à ses qualifications, à ses assurances ainsi que les éléments de présentation et de réalisation communiqués par le PROFESSIONNEL.",
        "**« Identifiants »** : désigne les identifiants de connexion et le mot de passe personnel permettant au PROFESSIONNEL d’accéder à son espace professionnel sur la PLATEFORME.",
        "**« Mise en relation »** : désigne le service permettant à un Particulier d’identifier, de consulter et de prendre contact avec un ou plusieurs PROFESSIONNELS référencés sur la PLATEFORME, en fonction de ses besoins et de son projet.",
        "**« Particulier »** : désigne toute personne physique utilisant la PLATEFORME à des fins non professionnelles afin de rechercher un PROFESSIONNEL pour la réalisation de travaux.",
        "**« Plateforme »** : désigne le site internet et/ou l’application mobile MENAO, exploités par MENAO FRANCE, permettant notamment la mise en relation entre les Particuliers et les PROFESSIONNELS du bâtiment et l’accès aux différents outils et Services proposés.",
        "**« Partie(s) »** : désigne la SOCIÉTÉ et/ou le PROFESSIONNEL et, lorsque le contexte le prévoit, le Particulier.",
        "**« Professionnel »** : désigne toute personne physique ou morale exerçant une activité professionnelle dans le secteur du bâtiment, régulièrement immatriculée et inscrite sur la PLATEFORME afin de bénéficier des Services proposés par MENAO FRANCE.",
        "**« Score MENAO »** : désigne l’indicateur de notation des PROFESSIONNELS, établi sur 100 points selon les critères définis à l’annexe 5. Il constitue l’un des paramètres du classement des PROFESSIONNELS sur la PLATEFORME, dont les modalités sont précisées à ladite annexe et dans les CGU.",
        "**« Services »** : désigne l’ensemble des fonctionnalités et services numériques proposés par MENAO FRANCE sur la PLATEFORME, comprenant notamment la mise en relation, la présentation de la Fiche professionnelle, la réception et la gestion de Demande de travaux ainsi que l’accès aux outils proposés selon la formule d’Abonnement souscrite.",
        "**« Traceurs »** : désigne les cookies et autres technologies permettant de stocker des informations sur le terminal du PROFESSIONNEL ou d’accéder à des informations qui y sont déjà stockées, notamment à des fins de fonctionnement, de mesure d’audience et d’analyse de l’utilisation de la PLATEFORME.",
        "**« Utilisateur »** : désigne toute personne utilisant la PLATEFORME MENAO FRANCE, PROFESSIONNEL ou Particulier.",
        "**« Visiteur »** : désigne toute personne qui accède à la PLATEFORME ou la consulte, sans nécessairement créer de Compte Utilisateur. Le PROFESSIONNEL constitue un Visiteur au sens des présentes CGU lorsqu’il consulte la PLATEFORME.",
      ],
    },
    {
      type: "h2",
      id: "article-ii",
      text: "Article II – Objet des CGU",
    },
    {
      type: "p",
      text: "Les présentes CGU ont pour objet de définir les conditions et modalités d’accès et d’utilisation de la PLATEFORME par le PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Elles précisent notamment les règles applicables à la création et à la gestion de son espace professionnel, à la publication de sa Fiche professionnelle, à la réception et au traitement des Demandes de travaux ainsi qu’à l’utilisation des différents outils et fonctionnalités mise à sa disposition.",
    },
    {
      type: "p",
      text: "Les présentes CGU sont complémentaires du CONTRAT conclu entre MENAO FRANCE et le PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Les conditions d’adhésion, de souscription, de durée, de renouvellement et de résiliation de l’Abonnement, ainsi que les conditions financières applicables, sont régies par le CONTRAT.",
    },
    {
      type: "h2",
      id: "article-iii",
      text: "Article III – Modalités d’application des CGU",
    },
    {
      type: "h3",
      text: "3.1 Domaine d’application",
    },
    {
      type: "p",
      text: "Les présentes CGU sont rédigées en langue française et s’appliquent à tout PROFESSIONNEL accédant à la PLATEFORME ou utilisant les Services proposés par MENAO FRANCE.",
    },
    {
      type: "p",
      text: "Elles s’appliquent à l’ensemble des fonctionnalités accessibles au PROFESSIONNEL, sous réserve des limites et conditions d’utilisation propres à la formule d’Abonnement souscrite et des fonctionnalités effectivement mises à disposition par MENAO FRANCE.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL reconnaît que certaines fonctionnalités peuvent être accessibles uniquement dans le cadre de formules d’Abonnement spécifiques ou être soumises à des quotas et conditions d’utilisation particuliers.",
    },
    {
      type: "p",
      text: "Les présentes CGU ne régissent pas les relations contractuelles conclues directement entre le PROFESSIONNEL et les Particuliers, lesquelles demeurent soumises aux conditions convenues entre eux et aux dispositions légales et réglementaires applicables.",
    },
    {
      type: "p",
      text: "MENAO FRANCE n’est en aucun cas responsable des pratiques commerciales mises en œuvre sur d’autres sites internet, applications ou sociétés auxquels le PROFESSIONNEL aurait accès depuis la PLATEFORME par les liens hypertextes, logos, boutons, etc., situés sur la PLATEFORME. Il appartient au PROFESSIONNEL de se référer aux conditions générales desdits sites, applications ou sociétés avant de contracter avec ces services.",
    },
    {
      type: "p",
      text: "MENAO FRANCE se réserve le droit d’utiliser d’autres sites internet/applications sur la PLATEFORME pour le bon fonctionnement des Services.",
    },
    {
      type: "p",
      text: "Ainsi, la plateforme STRIPE peut être utilisée pour procéder au paiement du Prix des Services.",
    },
    {
      type: "p",
      text: "MENAO FRANCE n’est en aucun cas responsable de la relation contractuelle qui existe entre les PROFESSIONNELS et les autres sites internet/applications sur la PLATEFORME. Les conditions générales de vente des autres sites internet/applications référencés sur la PLATEFORME s’appliquent pour la vente de leur service aux PROFESSIONNELS.",
    },
    {
      type: "h3",
      text: "3.2 Acceptation des CGU",
    },
    {
      type: "p",
      text: "L’accès à la PLATEFORME et l’utilisation des Services impliquent la prise de connaissance et l’acceptation préalable des présentes CGU.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL doit donc lire attentivement et accepter expressément les présentes Conditions avant toute création de son Compte Utilisateur via les applications mobiles et/ou site internet.",
    },
    {
      type: "p",
      text: "La création d’un Compte Utilisateur est un préalable obligatoire pour pouvoir solliciter les Services fournis par la PLATEFORME MENAO FRANCE.",
    },
    {
      type: "p",
      text: "**Le PROFESSIONNEL reconnaît avoir pu prendre connaissance des présentes CGU avant leur acceptation, accessibles sur le Site et l’Application, dans la rubrique « CGU », et les avoir acceptées en cliquant à l’endroit indiqué préalablement à l’Utilisation des Services fournis. Elles lui sont opposables conformément aux termes de l’article 1119 du Code civil.**",
    },
    {
      type: "p",
      text: "**Il s’engage à les respecter pendant toute la durée de son utilisation de la PLATEFORME.**",
    },
    {
      type: "p",
      text: "L’acceptation des CGU est recueillie au moyen du dispositif prévu à cet effet lors de l’inscription ou de la première connexion du PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Les CGU applicables sont celles en vigueur au jour de la date d’accès à la PLATEFORME par le PROFESSIONNEL.",
    },
    {
      type: "h3",
      text: "3.3 Opposabilité des documents contractuels",
    },
    {
      type: "p",
      text: "Les documents contractuels régissant l’utilisation de la PLATEFORME par le PROFESSIONNEL sont les suivants, par ordre de priorité décroissant, à l’exclusion de tous autres documents, prospectus, catalogues ou photographies qui n’ont qu’une valeur indicative :",
    },
    {
      type: "list",
      items: [
        "le CONTRAT d’adhésion et d’abonnement et ses annexes ;",
        "les présentes CGU et ses éventuelles annexes ;",
        "la Charte qualité ;",
        "l’Engagement du PROFESSIONNEL ;",
        "la Politique de confidentialité applicable aux PROFESSIONNEL ;",
        "le cas échéant, l’accord relatif au traitement des données à caractère personnel pour le compte du PROFESSIONNEL.",
      ],
    },
    {
      type: "p",
      text: "En cas de contradiction entre les documents contractuels, les stipulations du CONTRAT prévaudront pour les questions relatives à l’adhésion, à l’Abonnement, aux conditions financières, à la durée et à la réalisation de la relation contractuelle.",
    },
    {
      type: "p",
      text: "Les présentes CGU prévaudront pour les modalités pratiques et techniques d’utilisation de la PLATEFORME, sous réserve des stipulations particulières du CONTRAT et des dispositions légales impératives.",
    },
    {
      type: "p",
      text: "Pour les traitements de données à caractère personnel, les dispositions de la Politique de confidentialité et, le cas échéant, de l’accord relatif au traitement des données personnelles prévaudront pour la définition des rôles respectifs des PARTIES, les instructions de traitement et les obligations applicables en matière de protection des données, sous réserve des dispositions impératives du règlement (UE) 2016/679. »",
    },
    {
      type: "p",
      text: "Les présentes CGU remplacent tout accord ou document contractuel antérieur pouvant lier la SOCIÉTÉ et le PROFESSIONNEL.",
    },
    {
      type: "h3",
      text: "3.4 Modification des CGU",
    },
    {
      type: "p",
      text: "MENAO FRANCE se réserve le droit de modifier les présentes CGU afin de tenir compte des évolutions légales, réglementaires, techniques ou fonctionnelles de la PLATEFORME.",
    },
    {
      type: "p",
      text: "Toute modification des présentes CGU est portée à la connaissance du PROFESSIONNEL sur un support durable, notamment par courrier électronique, et fait l’objet d’un préavis raisonnable et proportionné à la nature et à l’ampleur de la modification, lequel ne peut être inférieur à QUINZE (15) jours, conformément à l’article 3, paragraphe 2, du règlement (UE) 2019/1150.",
    },
    {
      type: "p",
      text: "La notification précise les modifications envisagées et leur date d’entrée en vigueur. Lorsque les modifications nécessitent des adaptations techniques ou commerciales de la part du PROFESSIONNEL, le préavis est prolongé dans la mesure nécessaire.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL qui n’accepte pas les modifications proposées peut résilier le CONTRAT dans les QUINZE (15) jours suivant la réception de leur notification, conformément aux dispositions du règlement (UE) 2019/1150 et de l’article 15 du CONTRAT.",
    },
    {
      type: "p",
      text: "Conformément à l’article 3 du règlement (UE) 2019/1150, pendant le délai de préavis, l’offre de nouveaux biens ou services aux services d’intermédiation en ligne est considéré comme un acte positif clair de renonciation au délai de préavis, sauf dans les cas où le délai de préavis raisonnable et proportionné est supérieur à QUINZE (15) jours en raison des changements apportés aux conditions générales, qui imposent à la SOCIÉTÉ d’apporter des modifications techniques importantes à ses biens ou services. En pareil cas, la renonciation au délai de préavis n’est pas considérée comme étant automatique lorsque MENAO FRANCE offre de nouveaux biens et services.",
    },
    {
      type: "p",
      text: "Les modifications ne prennent pas effet rétroactivement, sauf lorsqu’elles sont nécessaires pour respecter une obligation légale ou réglementaire ou lorsqu’elles sont favorables au PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Le préavis ne s’applique pas dans les cas prévus à l’article 3, paragraphe 4, du règlement (UE) 2019/1150, notamment lorsqu’une obligation légale ou réglementaire impose une modification immédiate ou lorsqu’une modification exceptionnelle est nécessaire pour faire face à un danger imprévu et imminent lié à la protection de la PLATEFORME, des consommateurs ou des PROFESSIONNELS contre la fraude, les logiciels malveillants, les spams, les violations de données ou d’autres risques de cybersécurité. Dans ces hypothèses, MENAO FRANCE communique au PROFESSIONNEL les motifs justifiant l’absence de préavis.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL peut conserver les présentes CGU sur un support durable ou en demander un exemplaire à MENAO FRANCE à l’adresse suivante : contact@menao.fr",
    },
    {
      type: "h2",
      id: "article-iv",
      text: "Article IV – Description des services",
    },
    {
      type: "p",
      text: "La PLATEFORME permet au PROFESSIONNEL de bénéficier de différents Services destinés à faciliter la présentation de son activité, la réception de demandes de travaux et la gestion de ses relations avec les Particuliers.",
    },
    {
      type: "p",
      text: "Selon la formule d’Abonnement souscrite et les fonctionnalités effectivement disponibles, les Services peuvent notamment comprendre :",
    },
    {
      type: "list",
      items: [
        "la création et la publication d’une Fiche professionnelle ;",
        "la présentation de ses métiers, spécialités et zones géographiques d’intervention ;",
        "la réception de Demandes de travaux correspondant à son activité ;",
        "la consultation et la gestion des Demandes de travaux reçues ;",
        "la mise à disposition d’outils de communication avec les Particuliers ;",
        "l’accès à un service de secrétariat téléphonique, notamment par l’intermédiaire de l’assistance virtuelle « Manon », permettant la prise en charge d’appels téléphoniques dans les conditions et limites prévues par la formule d’Abonnement souscrite ;",
        "l’accès à un service d’envoi de message téléphonique de rappel, dans la limite des quotas mensuels prévus par la formule d’Abonnement souscrite ;",
        "la création et la gestion de devis et de factures ;",
        "l’utilisation d’un outil de signature électronique ;",
        "l’accès à des fonctionnalités de paiement en ligne ;",
        "l’accès à des outils de suivi des chantiers ;",
        "l’utilisation d’outils d’assistance à la préparation de devis et au chiffrage de travaux ;",
        "l’accès à des fonctionnalités d’analyse de documents techniques, notamment de plans.",
      ],
    },
    {
      type: "p",
      text: "Le contenu précis des prestations, les limites d’utilisation et les éventuels quotas associés à chaque formule sont définis dans le CONTRAT et dans la grille tarifaire qui lui est annexée.",
    },
    {
      type: "p",
      text: "Les fonctionnalités présentées comme susceptibles d’évolution ou de développement ne constituent pas des Services disponibles tant qu’elles n’ont pas été effectivement mises à disposition par MENAO FRANCE.",
    },
    {
      type: "p",
      text: "MENAO FRANCE se réserve la possibilité de faire évoluer les Services et les fonctionnalités de la PLATEFORME, dans les conditions prévues par le CONTRAT et les présentes CGU.",
    },
    {
      type: "h2",
      id: "article-v",
      text: "Article V – Accès et utilisation de la plateforme",
    },
    {
      type: "h3",
      text: "5.1 Conditions d’accès",
    },
    {
      type: "p",
      text: "L’accès à la PLATEFORME nécessite un équipement compatible et une connexion à Internet.",
    },
    {
      type: "p",
      text: "Il appartient au PROFESSIONNEL de disposer des équipements, logiciels et moyens de connexion nécessaires à l’utilisation des Services.",
    },
    {
      type: "p",
      text: "Les frais liés à l’accès à Internet, aux équipements et aux moyens de communication utilisés demeurent à la charge du PROFESSIONNEL.",
    },
    {
      type: "h3",
      text: "5.2 Création et gestion de l’espace professionnel",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL accède à son espace professionnel au moyen des Identifiants créés lors de son inscription.",
    },
    {
      type: "p",
      text: "Il lui appartient de renseigner les informations demandées et de transmettre les documents justificatifs nécessaires à la création et à la validation de son compte.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure responsable de l’exactitude, de la sincérité et de l’actualité des informations communiquées.",
    },
    {
      type: "p",
      text: "Il s’engage à procéder sans délai à leur mise à jour en cas de modification affectant notamment son identité, sa dénomination, son adresse, son activité, ses métiers, ses qualifications, ses assurances ou ses coordonnées.",
    },
    {
      type: "h3",
      text: "5.3 Publication et gestion de la Fiche professionnelle",
    },
    {
      type: "p",
      text: "La Fiche professionnelle est créée à partir des informations, documents, photographies et éléments de présentation communiqués par le PROFESSIONNEL, dans les formats indiqués sur la PLATEFORME.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure seul responsable du contenu des informations et éléments qu’il transmet aux fins de publication.",
    },
    {
      type: "p",
      text: "Il garantit notamment que les informations publiées sont exactes, à jour et conformes aux dispositions légales et réglementaires applicables.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL s’engage à ne communiquer aucun contenu illicite, trompeur, mensonger, diffamatoire ou portant atteinte aux droits des tiers.",
    },
    {
      type: "p",
      text: "MENAO FRANCE se réserve la possibilité de demander toute précision ou justificatif complémentaire, de refuser la publication d’un contenu manifestement illicite ou non conforme aux présentes CGU et de procéder à son retrait dans les conditions prévues au CONTRAT.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL doit veiller à l’actualisation régulière de sa Fiche professionnelle, notamment en cas de changement de coordonnées, de spécialités, de zone d’intervention ou de situation assurantielle.",
    },
    {
      type: "h3",
      text: "5.4 Utilisation des Identifiants",
    },
    {
      type: "p",
      text: "Les Identifiants sont personnels et confidentiels.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL s’interdit de les communiquer à des tiers non autorisés et demeure responsable de leur conservation et de leur utilisation.",
    },
    {
      type: "p",
      text: "Lorsqu’une formule d’Abonnement permet la création de plusieurs Comptes Utilisateurs au sein de son entreprise, le PROFESSIONNEL demeure responsable de l’utilisation de ces comptes par les membres de son équipe.",
    },
    {
      type: "p",
      text: "En cas de perte, de vol ou d’utilisation non autorisée de ses Identifiants, le PROFESSIONNEL devra en informer MENAO FRANCE dans les meilleurs délais, à l’adresse électronique suivante : contact@menao.fr",
    },
    {
      type: "p",
      text: "MENAO FRANCE ne saurait être tenue responsable d’une utilisation frauduleuse du Compte Utilisateur résultant d’un manquement du PROFESSIONNEL à ses obligations de sécurité, sous réserves de ses propres obligations légales et contractuelles.",
    },
    {
      type: "h3",
      text: "5.5 Réception et traitement des Demandes de travaux",
    },
    {
      type: "p",
      text: "Les Demandes de travaux sont susceptibles d’être transmises au PROFESSIONNEL en fonction notamment de ses métiers, de ses spécialités, de sa zone géographique d’intervention et des informations communiquées par le Particulier.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL peut consulter les demandes reçues depuis son espace professionnel et doit y répondre librement sur chacune d’elles, en choisissant de l’accepter ou de la refuser.",
    },
    {
      type: "p",
      text: "Il lui appartient de prendre contact avec le Particulier, de solliciter les précisions nécessaires, d’organiser une éventuelle visite et d’établir, le cas échéant, un devis adapté au projet présenté.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure seul responsable de l’examen de chaque demande et de la décision d’accepter ou de refuser le chantier envisagé.",
    },
    {
      type: "p",
      text: "La réception d’une Demande de travaux ne constitue ni une commande ferme, ni une garantie de conclusion d’un contrat, ni une garantie de réalisation de travaux.",
    },
    {
      type: "p",
      text: "MENAO FRANCE ne garantit aucun volume de demandes, aucun nombre de chantiers signés et aucun chiffre d’affaires au PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Les plafonds mensuels de demandes éventuellement associés à une formule d’Abonnement constituent des limites d’utilisation et non des volumes garantis.",
    },
    {
      type: "h3",
      text: "5.6 Zone géographique d’intervention et disponibilités",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL peut renseigner sur la PLATEFORME son adresse professionnelle et/ou sa zone géographique d’intervention ainsi que, lorsque cette fonctionnalité est disponible, ses disponibilités.",
    },
    {
      type: "p",
      text: "Ces informations sont utilisées par MENAO afin de faciliter la mise en relation entre les demandes des Particuliers et les PROFESSIONNELS susceptibles d’y répondre, notamment au regard de la localisation du chantier et de la zone d’intervention déclarée par le PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Il est expressément précisé que MENAO ne procède à aucune géolocalisation du PROFESSIONNEL et ne collecte pas sa position géographique au moyen de son téléphone ou de tout autre terminal. La localisation prise en compte repose exclusivement sur l’adresse professionnelle et/ou la zone géographique d’intervention renseignées par le PROFESSIONNEL sur la PLATEFORME.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL s’engage à maintenir ces informations à jour afin de permettre à MENAO de lui proposer des demandes correspondant à son activité et à son périmètre d’intervention, ainsi qu’à ses disponibilités lorsqu’elles sont renseignées.",
    },
    {
      type: "h3",
      text: "5.7 Assistance par intelligence artificielle et outils d’aide au chiffrage",
    },
    {
      type: "p",
      text: "Certaines fonctionnalités de la PLATEFORME peuvent recourir à des outils automatisés ou à des technologies d’intelligence artificielle afin d’assister le PROFESSIONNEL dans la préparation de ses devis, l’analyse de documents techniques ou le traitement des informations relatives à un projet de travaux.",
    },
    {
      type: "p",
      text: "Les résultats fournis par ces outils constituent des suggestions ou des estimations indicatives.",
    },
    {
      type: "p",
      text: "Ils ne constituent ni un devis définitif, ni une expertise technique, ni une validation réglementaire ou contractuelle du projet.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure seul responsable de la vérification des informations, données, métrés, quantités, prix, matériaux et éléments techniques utilisés pour établir ses devis et réaliser ses travaux.",
    },
    {
      type: "p",
      text: "Il lui appartient de contrôler et, le cas échéant, de corriger les résultats proposés avant toute transmission au Particulier ou utilisation dans le cadre de son activité.",
    },
    {
      type: "p",
      text: "MENAO FRANCE ne garantit pas l’exactitude, l’exhaustivité ou la pertinence des résultats générés par ces outils, sous réserve de ses propres obligations légales et contractuelles.",
    },
    {
      type: "h2",
      id: "article-vi",
      text: "Article VI – Classement et visibilité des professionnels",
    },
    {
      type: "h3",
      text: "6.1 Principes de classement",
    },
    {
      type: "p",
      text: "La PLATEFORME peut proposer aux Particuliers des résultats de recherche et des Fiches professionnelles classés selon des critères de pertinence destinés à faire correspondre les projets des Particuliers aux PROFESSIONNELS susceptibles de les réaliser.",
    },
    {
      type: "p",
      text: "Le classement repose principalement sur les paramètres suivants :",
    },
    {
      type: "list",
      items: [
        "la correspondance entre les métiers et spécialités du PROFESSIONNEL et le projet du Particulier ;",
        "la proximité géographique du PROFESSIONNEL par rapport au lieu du projet ;",
        "les disponibilités du PROFESSIONNEL au regard des dates souhaitées par le Particulier ;",
        "le caractère local du PROFESSIONNEL ;",
        "le cas échéant, le nombre de demandes reçues par le PROFESSIONNEL pendant sa période gratuite ;",
        "le Score MENAO, calculé selon les critères et pondérations définis à l’article 6.3 et en annexe 5 du CONTRAT.",
      ],
    },
    {
      type: "p",
      text: "La proximité géographique et les disponibilités constituent des paramètres prioritaires dans la présentation des PROFESSIONNELS. Le Score MENAO constitue un paramètre complémentaire du classement et ne constitue pas, à lui seul, le critère déterminant de l’ordre d’affichage.",
    },
    {
      type: "p",
      text: "Afin de permettre aux nouveaux PROFESSIONNELS de bénéficier d’une visibilité initiale, MENAO FRANCE peut appliquer une mesure de mise en avant consistant à présenter en troisième position l’un des PROFESSIONNELS validés depuis moins de QUATRE-VINGT-DIX (90) jours ou ayant réalisé moins de TROIS (3) chantiers à terme, lorsqu’aucun PROFESSIONNEL répondant à ces critères ne figure parmi les cinq premiers résultats.",
    },
    {
      type: "p",
      text: "Cette mesure de mise en avant ne dépend d’aucun paiement, ne constitue pas une garantie de classement permanent et est appliquée dans les conditions précisées en annexe 5 du CONTRAT.",
    },
    {
      type: "p",
      text: "Les principaux paramètres de classement et leur importance relative sont portés à la connaissance des PROFESSIONNELS sur la PLATEFORME, dans la rubrique [« Critères de classement »](/criteres-de-classement).",
    },
    {
      type: "p",
      text: "Ces critères sont susceptibles d’être ajustés en fonction des évolutions de la PLATEFORME, sous réserve de l’information requise par les dispositions applicables.",
    },
    {
      type: "h3",
      text: "6.2 Absence de classement en fonction de la formule d’Abonnement",
    },
    {
      type: "p",
      text: "Le classement des PROFESSIONNELS n’est pas déterminé par le montant de l’Abonnement ou par la formule souscrite.",
    },
    {
      type: "p",
      text: "La souscription à une formule supérieure ne garantit pas au PROFESSIONNEL d’être davantage proposé aux Particuliers. La sélection et la présentation des PROFESSIONNELS par MENAO FRANCE sont effectuées en fonction des caractéristiques du projet du Particulier et des critères de mise en relation définis par MENAO FRANCE à l’article VI.1 indépendamment de la formule d’Abonnement souscrite.",
    },
    {
      type: "p",
      text: "Les fonctionnalités et quotas associés aux différentes formules demeurent toutefois ceux définis dans le CONTRAT et sa grille tarifaire annexée, disponible sur la PLATEFORME.",
    },
    {
      type: "h3",
      text: "6.3 Score MENAO",
    },
    {
      type: "p",
      text: "Le Score MENAO constitue un indicateur établi sur 100 points à partir de critères objectifs destinés à apprécier la fiabilité des informations communiquées par le PROFESSIONNEL, son expérience, ses qualifications, sa réactivité et la satisfaction des Particuliers.",
    },
    {
      type: "p",
      text: "Il est calculé selon la pondération suivante :",
    },
    {
      type: "list",
      items: [
        "Avis des clients : 40 points ;",
        "Badge « Assuré et vérifié » : 20 points ;",
        "Expérience professionnelle : 10 points ;",
        "Diplômes et qualifications : 10 points ;",
        "Complétude de la Fiche professionnelle : 10 points ;",
        "Réactivité du PROFESSIONNEL : 10 points.",
      ],
    },
    {
      type: "p",
      text: "Les modalités d’appréciation de chacun de ces critères, les conditions d’actualisation du score et les éventuelles conséquences d’une absence d’information sont détaillées en annexe 5 du CONTRAT et dans la rubrique [« Critères de classement »](/criteres-de-classement) de la PLATEFORME.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL est informé que le Score MENAO peut évoluer en fonction des informations et éléments pris en compte par la PLATEFORME.",
    },
    {
      type: "p",
      text: "Le Score MENAO ne constitue ni une certification professionnelle, ni une garantie de la qualité des travaux, ni une assurance de satisfaction des Particuliers. Il constitue un indicateur d’information et ne vaut ni garantie ni recommandation de MENAO FRANCE.",
    },
    {
      type: "p",
      text: "La souscription à une formule d’Abonnement supérieure ou le versement d’une rémunération complémentaire à MENAO FRANCE ne confère aucun avantage dans le calcul du Score MENAO ou dans le classement des PROFESSIONNELS.",
    },
    {
      type: "h2",
      id: "article-vii",
      text: "Article VII – Avis et évaluations des utilisateurs",
    },
    {
      type: "h3",
      text: "7.1 Principe de l’évaluation réciproque",
    },
    {
      type: "p",
      text: "La PLATEFORME met en place un dispositif d’évaluation réciproque, sous forme d’avis, destiné à permettre aux UTILISATEURS de partager leur expérience à la suite d’une mise en relation ou d’une relation commerciale intervenue par l’intermédiaire de MENAO FRANCE.",
    },
    {
      type: "p",
      text: "À ce titre :",
    },
    {
      type: "list",
      items: [
        "le PARTICULIER peut publier un avis sur la Fiche professionnelle du PROFESSIONNEL avec lequel il a été mis en relation par l’intermédiaire de la PLATEFORME ;",
        "le PROFESSIONNEL peut évaluer le PARTICULIER avec lequel il a été mis en relation par l’intermédiaire de la PLATEFORME.",
      ],
    },
    {
      type: "p",
      text: "Ces avis ont pour objet de permettre aux UTILISATEURS de faire état de leur expérience respective et de contribuer à la fiabilité des informations disponibles sur la PLATEFORME.",
    },
    {
      type: "p",
      text: "Le dépôt d’une évaluation demeure facultatif et relève de la seule initiative de son auteur. Il ne peut être subordonné à l’obligation de publier une appréciation favorable ou défavorable.",
    },
    {
      type: "p",
      text: "Les avis doivent reposer sur une expérience réelle et personnelle entre les UTILISATEURS concernés, à la suite d’une mise en relation, d’échanges intervenus et/ou de travaux réalisés, intervenus par l’intermédiaire de la PLATEFORME.",
    },
    {
      type: "h3",
      text: "7.2 Modalités de notation des PROFESSIONNELS par les Particuliers",
    },
    {
      type: "p",
      text: "Le PARTICULIER peut évaluer le PROFESSIONNEL à l’issue de leur mise en relation et, le cas échéant, après la réalisation des travaux.",
    },
    {
      type: "p",
      text: "Ces Avis peuvent notamment porter sur la qualité de la mise en relation, les échanges avec le PROFESSIONNEL, le déroulement du projet ou, lorsque des travaux ont effectivement été réalisés, sur les prestations exécutées.",
    },
    {
      type: "p",
      text: "L’évaluation repose sur un questionnaire composé de plusieurs questions portant sur différents critères relatifs à l’expérience du Particulier avec le PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Le Particulier peut également, lorsque cette fonctionnalité est disponible, accompagner son évaluation d’un commentaire écrit permettant de préciser son expérience.",
    },
    {
      type: "p",
      text: "Le Particulier s’engage à répondre de manière sincère et objective, sur la base de son expérience effective avec le PROFESSIONNEL concerné.",
    },
    {
      type: "p",
      text: "Il lui appartient de ne publier aucun contenu mensonger, trompeur, injurieux, diffamatoire, discriminatoire, menaçant ou portant atteinte aux droits des tiers.",
    },
    {
      type: "h3",
      text: "7.3 Modalités de notation des Particuliers par les PROFESSIONNELS",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL peut également attribuer une évaluation au Particulier avec lequel il a été mis en relation par l’intermédiaire de la PLATEFORME.",
    },
    {
      type: "p",
      text: "Cette évaluation repose sur plusieurs critères destinés à apprécier le déroulement de la relation avec le Particulier, notamment la qualité des échanges, la clarté de la demande, le respect des rendez-vous convenus et le comportement adapté au cours de la relation.",
    },
    {
      type: "p",
      text: "Les réponses apportées par le PROFESSIONNEL permettent, le cas échéant, à la PLATEFORME de calculer un indicateur d’évaluation du Particulier selon les modalités définies par MENAO FRANCE.",
    },
    {
      type: "p",
      text: "Cette évaluation est destinée à un usage interne par MENAO FRANCE. Elle n’est pas publiée sur la PLATEFORME, n’est pas affichée sur les Fiches professionnelles et n’est pas communiquée aux autres PROFESSIONNELS.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL s’engage à attribuer cette évaluation de manière sincère, objective et proportionnée, sur la base de son expérience effective avec le Particulier concerné.",
    },
    {
      type: "p",
      text: "Il s’interdit notamment de formuler des appréciations discriminatoires, injurieuses, diffamatoires ou étrangères à la relation intervenue par l’intermédiaire de la PLATEFORME.",
    },
    {
      type: "p",
      text: "Les modalités de collecte, de traitement, d’utilisation et de conservation de ces évaluations sont précisées dans la Politique de confidentialité de MENAO FRANCE.",
    },
    {
      type: "h3",
      text: "7.4 Publication immédiate des Avis des Particuliers",
    },
    {
      type: "p",
      text: "Les Avis et évaluations des PROFESSIONNELS attribués par les Particuliers sont publiés sur la PLATEFORME dès leur transmission, sans contrôle préalable systématique par MENAO FRANCE.",
    },
    {
      type: "p",
      text: "Le PARTICULIER est informé que son Avis est susceptible d’être rendu immédiatement accessible aux UTILISATEURS de la PLATEFORME et consultable sur la Fiche professionnelle du PROFESSIONNEL concerné.",
    },
    {
      type: "p",
      text: "La publication immédiate n’exclut pas la réalisation de contrôles a posteriori par MENAO FRANCE, notamment à la suite d’un signalement, d’une contestation ou de la détection d’un contenu susceptible de contrevenir aux présentes CGU ou aux dispositions légales et réglementaires applicables.",
    },
    {
      type: "p",
      text: "MENAO FRANCE peut notamment procéder à des vérifications portant sur l’authenticité de l’expérience relatée, la cohérence des informations communiquées et le respect des règles de publication prévues au présent article.",
    },
    {
      type: "h3",
      text: "7.5 Contrôle et modération a posteriori des Avis",
    },
    {
      type: "p",
      text: "MENAO FRANCE met en œuvre une procédure de contrôle et de modération des Avis publiés sur la PLATEFORME.",
    },
    {
      type: "p",
      text: "Dans ce cadre, MENAO FRANCE peut notamment :",
    },
    {
      type: "list",
      items: [
        "examiner les Avis à la suite d’un signalement effectué par un PROFESSIONNEL, un PARTICULIER ou un tiers ;",
        "solliciter des précisions auprès de l’auteur de l’Avis ou du PROFESSIONNEL concerné;",
        "demander la communication de tout élément justificatif utile permettant d’apprécier la réalité de l’expérience relatée ;",
        "procéder à toute vérification raisonnablement nécessaire au regard des informations dont elle dispose.",
      ],
    },
    {
      type: "p",
      text: "Lorsque la situation le justifie, notamment en présence d’un signalement motivé faisant apparaître un doute sérieux sur l’authenticité ou la licéité d’un Avis, MENAO FRANCE peut décider de suspendre temporairement sa visibilité sur la PLATEFORME pendant la durée nécessaire à l’examen de la situation.",
    },
    {
      type: "p",
      text: "Cette suspension constitue une mesure provisoire de modération. Elle ne préjuge pas de la décision définitive de MENAO FRANCE quant au maintien, au retrait ou à la remise en ligne de l’Avis concerné.",
    },
    {
      type: "p",
      text: "Lorsque cela apparaît nécessaire, MENAO FRANCE peut prendre contact avec l’auteur de l’Avis et le PROFESSIONNEL concerné afin de recueillir leurs observations respectives et, le cas échéant, les justificatifs utiles à l’examen du signalement.",
    },
    {
      type: "p",
      text: "Le caractère négatif ou défavorable d’un Avis, son désaccord avec les observations du PROFESSIONNEL ou la seule contestation de son contenu ne constituent pas, à eux seuls, des motifs suffisants de suspension ou de retrait.",
    },
    {
      type: "h3",
      text: "7.6 Motifs de suspension ou de retrait des Avis",
    },
    {
      type: "p",
      text: "MENAO FRANCE peut suspendre temporairement la visibilité ou retirer un Avis lorsque celui-ci :",
    },
    {
      type: "list",
      items: [
        "ne repose pas sur une expérience réelle ou présente des éléments laissant raisonnablement douter de son authenticité ;",
        "est manifestement sans rapport avec une mise en relation ou une expérience avec le PROFESSIONNEL concerné ;",
        "comporte des propos injurieux, diffamatoires, discriminatoires, haineux, menaçants ou manifestement illicites ;",
        "contient des informations personnelles concernant des tiers qui ne sont pas nécessaires à la compréhension de l’expérience relatée ou dont la publication porte atteinte à leurs droits ;",
        "comporte des éléments publicitaires, promotionnels ou commerciaux sans rapport avec l’objet de l’Avis ;",
        "constitue une tentative de manipulation des Avis, notamment par la publication d’Avis multiples, fictifs ou coordonnés ;",
        "porte atteinte aux droits de propriété intellectuelle ou aux droits de tiers ;",
        "contrevient, de manière générale, aux dispositions légales et réglementaires applicables ou aux présentes CGU.",
      ],
    },
    {
      type: "p",
      text: "Lorsque MENAO FRANCE décide de ne pas maintenir un Avis en ligne ou d’en suspendre temporairement la visibilité, elle en informe son auteur et, lorsque cela est pertinent, le PROFESSIONNEL concerné, en précisant les motifs de sa décision dans les conditions prévues par les dispositions applicables.",
    },
    {
      type: "h3",
      text: "7.7 Signalement et contestation des Avis",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL dispose d’une fonctionnalité gratuite lui permettant de signaler à MENAO FRANCE tout Avis publié sur sa Fiche professionnelle lorsqu’il existe un doute motivé sur son authenticité ou lorsque son contenu paraît contraire aux dispositions légales et réglementaires applicables ou aux présentes CGU.",
    },
    {
      type: "p",
      text: "Le signalement doit être motivé et comporter les éléments permettant d’identifier l’Avis concerné ainsi que les raisons précises de la contestation. Le PROFESSIONNEL peut joindre tout justificatif utile à l’examen de sa demande.",
    },
    {
      type: "p",
      text: "Les signalements peuvent être effectués au moyen de la fonctionnalité dédiée sur la PLATEFORME ou, lorsque celle-ci n’est pas disponible, à l’adresse électronique suivante : contact@menao.fr",
    },
    {
      type: "p",
      text: "MENAO FRANCE examine les signalements de manière individualisée, objective et diligente, au regard des éléments communiqués et des informations dont elle dispose.",
    },
    {
      type: "p",
      text: "À l’issue de cet examen, MENAO FRANCE peut notamment :",
    },
    {
      type: "list",
      items: [
        "maintenir l’Avis en ligne lorsqu’aucun élément ne justifie son retrait ;",
        "solliciter des précisions ou justificatifs complémentaires auprès de l’auteur de l’Avis ou du PROFESSIONNEL concerné ;",
        "suspendre temporairement la visibilité de l’Avis lorsqu’une vérification complémentaire apparaît nécessaire ;",
        "retirer définitivement l’Avis lorsqu’un motif légitime le justifie.",
      ],
    },
    {
      type: "p",
      text: "Le dépôt d’un signalement n’entraîne pas automatiquement le retrait ou la suspension de l’Avis concerné.",
    },
    {
      type: "p",
      text: "MENAO FRANCE informe le PROFESSIONNEL de la décision prise à la suite de son signalement, dans des conditions compatibles avec la confidentialité des échanges avec l’auteur de l’Avis et avec la réglementation applicable.",
    },
    {
      type: "h3",
      text: "7.8 Modification et suppression des Avis",
    },
    {
      type: "p",
      text: "L’auteur d’un Avis demeure seul habilité à en demander la modification ou la suppression.",
    },
    {
      type: "p",
      text: "Le PARTICULIER peut ainsi modifier ou supprimer son Avis depuis son espace personnel, sous réserve des modalités techniques mises à disposition par la PLATEFORME.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL ne peut en aucun cas modifier ou supprimer lui-même un Avis publié sur sa Fiche professionnelle.",
    },
    {
      type: "p",
      text: "MENAO FRANCE ne procède pas à la modification du contenu d’un Avis à la place de son auteur et ne peut en altérer le sens ou la portée.",
    },
    {
      type: "p",
      text: "Toutefois, MENAO FRANCE conserve la faculté de suspendre temporairement la visibilité d’un Avis ou de procéder à son retrait lorsque son contenu contrevient aux présentes CGU ou aux dispositions légales et réglementaires applicables, notamment à la suite d’un signalement ou d’un contrôle effectué par ses soins.",
    },
    {
      type: "p",
      text: "En cas de modification d’un Avis par son auteur, la date de mise à jour est indiquée sur la PLATEFORME dans les conditions prévues par les dispositions applicables.",
    },
    {
      type: "h3",
      text: "7.9 Droit de réponse du PROFESSIONNEL",
    },
    {
      type: "p",
      text: "Chaque PROFESSIONNEL dispose de la possibilité de publier une réponse à chaque Avis publié sur sa Fiche professionnelle.",
    },
    {
      type: "p",
      text: "Cette réponse doit être directement en lien avec l’Avis auquel elle se rapporte. Elle doit demeurer mesurée, professionnelle et respectueuse des personnes concernées.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL s’interdit notamment de publier dans sa réponse des propos injurieux, diffamatoires, menaçants ou discriminatoires, des informations confidentielles, des données personnelles non nécessaires ou des éléments portant atteinte aux droits des PARTICULIERS ou des tiers.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL ne peut utiliser son droit de réponse pour diffuser des messages publicitaires, promouvoir des prestations sans rapport avec l’Avis concerné ou exercer des pressions sur son auteur afin d’obtenir la modification ou la suppression de celui-ci.",
    },
    {
      type: "p",
      text: "La réponse publiée est susceptible d’être affichée sur la Fiche professionnelle, à proximité de l’Avis auquel elle se rapporte.",
    },
    {
      type: "p",
      text: "Le droit de réponse ne confère pas au PROFESSIONNEL le droit de modifier ou de supprimer lui-même l’Avis du PARTICULIER.",
    },
    {
      type: "h3",
      text: "7.10 Présentation, date et conservation des Avis",
    },
    {
      type: "p",
      text: "Chaque Avis publié sur la PLATEFORME comporte sa date de publication ainsi que, lorsque cette information est disponible, la date de l’expérience à laquelle il se rapporte.",
    },
    {
      type: "p",
      text: "Les Avis sont présentés selon des critères de classement destinés à permettre aux UTILISATEURS d’en prendre connaissance de manière claire et transparente. Ces critères comprennent notamment leur ordre chronologique de publication, sans préjudice de la possibilité de les consulter selon d’autres critères de présentation proposés par la PLATEFORME.",
    },
    {
      type: "p",
      text: "MENAO FRANCE indique de manière claire et facilement accessible les modalités de publication, de contrôle, de modération et de conservation des Avis.",
    },
    {
      type: "p",
      text: "La publication d’un Avis est immédiate, dès son dépôt, sans préjudice des vérifications nécessaires à son contrôle et à sa modération.",
    },
    {
      type: "p",
      text: "La durée maximale de conservation et de mise à disposition publique d’un Avis est fixée à CINQ (5) ans à compter de sa publication, sous réserve des obligations légales de conservation, des nécessités liées à la constatation, à l’exercice ou à la défense de droits en justice et des règles applicables en matière de protection des données personnelles.",
    },
    {
      type: "h3",
      text: "7.11 Absence de contrepartie en échange des Avis",
    },
    {
      type: "p",
      text: "Le dépôt d’un Avis ne donne lieu à aucune rémunération, réduction, avantage commercial ou autre contrepartie accordée par MENAO FRANCE ou par le PROFESSIONNEL en échange de sa publication.",
    },
    {
      type: "p",
      text: "MENAO FRANCE s’interdit de favoriser ou de défavoriser artificiellement un PROFESSIONNEL en raison du caractère favorable ou défavorable des Avis publiés.",
    },
    {
      type: "h3",
      text: "7.12 Incidence des Avis sur le Score MENAO",
    },
    {
      type: "p",
      text: "Les Avis publiés par les Particuliers aux PROFESSIONNELS constituent l’un des critères pris en compte dans le calcul du Score MENAO, dans les conditions et selon la pondération définies à l’article 6.3 des présentes CGU et à l’annexe 5 du CONTRAT.",
    },
    {
      type: "p",
      text: "Les Avis représentent QUARANTE (40) points sur les CENT (100) points composant le Score MENAO.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL est informé que les Avis peuvent ainsi avoir une incidence sur son Score MENAO et, indirectement, sur sa position dans le Classement des PROFESSIONNELS, conformément aux paramètres et modalités de calculs communiqués par MENAO FRANCE.",
    },
    {
      type: "p",
      text: "Les évaluations attribuées par les PROFESSIONNELS aux PARTICULIERS ne sont pas prises en compte dans le calcul du Score MENAO et n’ont aucune incidence sur le classement des PROFESSIONNELS.",
    },
    {
      type: "p",
      text: "Le dépôt d’un signalement ou d’une contestation par le PROFESSIONNEL ne permet pas, à lui seul, de neutraliser un Avis dans le calcul de son Score MENAO.",
    },
    {
      type: "p",
      text: "MENAO FRANCE s’interdit de modifier artificiellement la notation d’un PROFESSIONNEL ou de favoriser ou défavoriser celui-ci en raison du caractère favorable ou défavorable des Avis publiés, en dehors de l’application des critères objectifs et transparents de calcul du Score MENAO.",
    },
    {
      type: "h3",
      text: "7.13 Responsabilité relative aux Avis",
    },
    {
      type: "p",
      text: "Les Avis et les réponses publiés ou communiqués sur la PLATEFORME sont rédigés sous la responsabilité de leurs auteurs respectifs.",
    },
    {
      type: "p",
      text: "MENAO FRANCE intervient en qualité d’exploitant de la PLATEFORME et met en œuvre les procédures de contrôle, de signalement et de modération prévues au présent article et par les dispositions légales et réglementaires applicables.",
    },
    {
      type: "p",
      text: "MENAO FRANCE ne garantit pas l’exactitude de l’ensemble des appréciations exprimées par les UTILISATEURS et ne saurait être tenue pour responsable des opinions personnelles exprimées dans les Avis, sous réserve de ses propres obligations légales et contractuelles, notamment en matière de contrôle, de modération et de traitement des signalements.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure libre de contester un Avis par les voies prévues au présent article et le cas échéant, d’exercer les recours dont il dispose en application des dispositions légales.",
    },
    {
      type: "h2",
      id: "article-viii",
      text: "Article VIII – Dispositif de parrainage entre professionnels",
    },
    {
      type: "p",
      text: "MENAO FRANCE peut proposer aux PROFESSIONNELS inscrits sur la PLATEFORME un dispositif de parrainage leur permettant de recommander la PLATEFORME à d’autres professionnels exerçant dans le secteur du bâtiment.",
    },
    {
      type: "p",
      text: "Dans ce cadre, le PROFESSIONNEL qui recommande la PLATEFORME est désigné comme le « PARRAIN » et le professionnel recommandé comme le « FILLEUL ».",
    },
    {
      type: "p",
      text: "Lorsque le FILLEUL s’inscrit sur la PLATEFORME au moyen du dispositif de parrainage mis à sa disposition et souscrit un Abonnement payant à l’issue de sa période gratuite de DEUX (2) mois, le PARRAIN peut bénéficier d’UN (1) mois supplémentaire d’Abonnement gratuit, sous réserve de la réalisation effective de la première échéance de paiement du FILLEUL.",
    },
    {
      type: "p",
      text: "Cet avantage correspond à UN (1) mois d’Abonnement offert au PARRAIN, destiné à être appliqué à l’issue de sa première période d’engagement de DOUZE (12) mois, conformément aux modalités prévues au CONTRAT.",
    },
    {
      type: "p",
      text: "Le bénéfice de cet avantage est subordonné à l’identification effective du parrainage par MENAO FRANCE et au respect des conditions du dispositif.",
    },
    {
      type: "p",
      text: "**Aucun avantage n’est dû lorsque le FILLEUL ne souscrit pas d’Abonnement payant ou lorsque son premier paiement n’est pas effectivement réalisé.**",
    },
    {
      type: "p",
      text: "Le dispositif de parrainage ne peut être utilisé à des fins frauduleuses, notamment par la création de comptes fictifs, l’auto-parrainage ou la mise en place de parrainages artificiels destinés à obtenir indûment des mois d’Abonnement gratuits.",
    },
    {
      type: "p",
      text: "MENAO FRANCE se réserve le droit de vérifier la réalité des parrainages déclarés et de refuser ou de retirer le bénéfice d’un avantage lorsque les conditions de son attribution ne sont pas réunies ou en cas de fraude.",
    },
    {
      type: "p",
      text: "Les conditions précises d’application du dispositif sont définies dans le CONTRAT.",
    },
    {
      type: "p",
      text: "En cas de contradiction entre le présent article et les stipulations du CONTRAT relatives au parrainage, les stipulations du CONTRAT prévaudront.",
    },
    {
      type: "h2",
      id: "article-ix",
      text: "Article IX – Engagements et obligations du professionnel",
    },
    {
      type: "p",
      text: "Dans le cadre de son utilisation de la PLATEFORME, le PROFESSIONNEL s’engage à :",
    },
    {
      type: "list",
      items: [
        "utiliser les Services conformément à leur destination et aux présentes CGU ;",
        "fournir des informations exactes, complètes et actualisées ;",
        "maintenir à jour sa Fiche professionnelle ;",
        "respecter les conditions d’accès et d’utilisation de son espace professionnel ;",
        "traiter les Demandes de travaux avec diligence et professionnalisme ;",
        "respecter la Charte qualité annexée au CONTRAT ;",
        "respecter les dispositions légales et réglementaires applicables à son activité ;",
        "ne publier aucun contenu illicite ou portant atteinte aux droits de tiers ;",
        "préserver la confidentialité des Identifiants et des informations auxquelles il accède ;",
        "utiliser les données des Particuliers uniquement dans le cadre de l’examen et du traitement des demandes qui lui sont adressées et conformément à la réglementation applicable ;",
        "ne pas utiliser la PLATEFORME à des fins frauduleuses, abusives ou étrangères à son objet.",
      ],
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure seul responsable de ses relations avec les Particuliers et de l’ensemble des engagements qu’il prend à leur égard.",
    },
    {
      type: "p",
      text: "Il s’engage notamment à ne pas présenter MENAO FRANCE comme intervenant dans l’exécution des travaux, comme garant de ses prestations ou comme son représentant.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL sera responsable du paiement de tous les frais pouvant être dus en raison de la fourniture de Services demandés par l’intermédiaire de son Compte Utilisateur, sauf si l’accès et l’utilisation de son compte résultent d’un cas de force majeure, du fait d’un tiers présentant les caractéristiques de la force majeure (exemple : hacking, piratage informatique) ou encore d’un manquement de MENAO FRANCE à son obligation de sécurité. Dans l’hypothèse d’un vol de carte bleue ou d’un vol d’informations bancaires, le PROFESSIONNEL est tenu de prévenir immédiatement son établissement bancaire afin de réaliser les démarches nécessaires.",
    },
    {
      type: "p",
      text: "En cas de manquement du PROFESSIONNEL à l’une de ses obligations ou de risque identifié pour la sécurité, l’intégrité ou le bon fonctionnement de la PLATEFORME, MENAO FRANCE pourra prendre toute mesure de restriction ou de suspension nécessaire et proportionnée, dans les conditions prévues à l’article XVI des présentes CGU et à l’article 14 du CONTRAT.",
    },
    {
      type: "p",
      text: "Toute mesure est prise dans le respect des obligations d’information, de motivation et de contestation prévues par les dispositions légales et réglementaires applicables, notamment par le règlement (UE) 2019/1150.",
    },
    {
      type: "p",
      text: "En présence d’un risque concret nécessitant une intervention immédiate, MENAO FRANCE pourra prendre une mesure conservatoire sans délai, dans les conditions prévues au CONTRAT, sans préjudice de son obligation d’en informer le PROFESSIONNEL sur un support durable avant ou au moment de sa prise d’effet, lorsque cette obligation est applicable.",
    },
    {
      type: "h2",
      id: "article-x",
      text: "Article X – Relations entre le professionnel et les particuliers",
    },
    {
      type: "h3",
      text: "10.1 Indépendance du PROFESSIONNEL",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL exerce son activité en toute indépendance et conserve la liberté de déterminer ses conditions d’intervention.",
    },
    {
      type: "p",
      text: "Il demeure seul décisionnaire quant à l’acceptation ou au refus des Demandes de travaux, à l’organisation de ses interventions, à la fixation de ses prix et à l’établissement de ses devis.",
    },
    {
      type: "p",
      text: "L’utilisation de la PLATEFORME ne crée aucun lien de subordination entre MENAO FRANCE et le PROFESSIONNEL.",
    },
    {
      type: "h3",
      text: "10.2 Formation du contrat de travaux",
    },
    {
      type: "p",
      text: "Tout contrat portant sur la réalisation de travaux est conclu directement entre le PROFESSIONNEL et le Particulier.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure seul responsable de l’établissement de ses devis, de ses factures, de la détermination de ses prix, des délais proposés, des conditions d’exécution et des garanties applicables.",
    },
    {
      type: "p",
      text: "MENAO FRANCE n’intervient pas dans la négociation ou la conclusion du contrat de travaux et ne dispose d’aucun pouvoir de représentation du PROFESSIONNEL.",
    },
    {
      type: "h3",
      text: "10.3 Interdiction de contournement et utilisation loyale de la PLATEFORME",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL s’engage à respecter les conditions techniques et contractuelles d’accès et d’utilisation de la PLATEFORME, notamment les limitations propres à sa formule d’Abonnement et les règles relatives à la sécurité des comptes et des données.",
    },
    {
      type: "p",
      text: "Il lui est notamment interdit de contourner les dispositifs techniques d’accès, de créer plusieurs comptes dans le but d’éluder les conditions de son Abonnement ou une mesure de suspension, d’accéder sans autorisation à des fonctionnalités ou données de la PLATEFORME, de procéder à une extraction systématique ou non autorisée des données et coordonnées accessibles sur la PLATEFORME, ou de recourir à tout procédé frauduleux destiné à bénéficier des Services sans respecter les conditions contractuelles applicables.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure libre de prendre contact avec les Particuliers qui lui sont présentés par l’intermédiaire de MENAO FRANCE, de négocier directement avec eux, de conclure les contrats de travaux correspondants et d’en assurer l’exécution, la facturation et le paiement, y compris en dehors de la PLATEFORME, sous réserve du respect des dispositions qui suivent.",
    },
    {
      type: "p",
      text: "La conclusion ou l’exécution directe d’un contrat de travaux entre le PROFESSIONNEL et un Particulier initialement mis en relation par MENAO FRANCE ne constitue donc pas, en elle-même, un contournement de la PLATEFORME.",
    },
    {
      type: "p",
      text: "En revanche, le PROFESSIONNEL s’interdit de recourir à tout procédé ayant pour objet ou pour effet de soustraire volontairement à la PLATEFORME une opération ou une fonctionnalité qui, compte tenu de la nature du projet et des modalités de fonctionnement de la PLATEFORME, avait vocation à être réalisée au moyen des Services proposés par MENAO FRANCE.",
    },
    {
      type: "p",
      text: "À ce titre, constitue notamment un contournement de la PLATEFORME le fait, pour le PROFESSIONNEL, de solliciter ou d’inciter un Particulier à ne pas utiliser, à interrompre ou à détourner les fonctionnalités de la PLATEFORME afin de poursuivre en dehors de celle-ci une opération initialement engagée au moyen de ses Services, notamment dans le but d’éviter l’application des conditions contractuelles ou des modalités d’utilisation applicables à ces fonctionnalités.",
    },
    {
      type: "p",
      text: "Cette interdiction concerne notamment les tentatives de détournement des fonctionnalités de transmission et de traitement des Demandes de travaux, d’établissement et de transmission des devis, de signature électronique, de paiement en ligne et de suivi des chantiers, lorsque ces fonctionnalités ont été effectivement sollicitées ou engagées dans le cadre du projet concerné.",
    },
    {
      type: "p",
      text: "Elle s’applique pendant le traitement de la Demande de travaux, les échanges et négociations engagés au moyen de la PLATEFORME et, le cas échéant, pendant l’exécution du chantier, ainsi qu’aux prestations complémentaires directement liées au projet initial, lorsque celles-ci résultent d’un procédé de contournement au sens du présent article.",
    },
    {
      type: "p",
      text: "Cette interdiction ne fait pas obstacle à la poursuite d’une relation commerciale préexistante entre le PROFESSIONNEL et un Particulier, dès lors que cette relation est antérieure à la mise en relation par MENAO FRANCE et peut être justifiée par le PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Elle ne saurait davantage avoir pour effet de limiter la liberté du PROFESSIONNEL de développer sa propre clientèle, de travailler avec des clients qu’il n’a pas connus par l’intermédiaire de la PLATEFORME ou de recourir à d’autres canaux de prospection et de commercialisation.",
    },
    {
      type: "p",
      text: "Tout manquement aux obligations prévues au présent article pourra donner lieu aux mesures de restriction, de suspension, de résiliation ou de radiation prévues à l’article 14 du CONTRAT, dans le respect des dispositions légales et réglementaires applicables.",
    },
    {
      type: "h3",
      text: "10.4 Absence de pouvoir de représentation",
    },
    {
      type: "p",
      text: "MENAO FRANCE ne dispose d’aucun mandat lui permettant de conclure un contrat de travaux au nom et pour le compte du PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Les éventuelles informations, estimations, suggestions ou propositions communiquées par MENAO FRANCE ne constituent ni une offre ferme, ni un engagement contractuel du PROFESSIONNEL.",
    },
    {
      type: "h2",
      id: "article-xi",
      text: "Article XI – Frais et paiements",
    },
    {
      type: "p",
      text: "Les conditions financières relatives à l’accès à la PLATEFORME, aux formules d’Abonnement, aux modalités de paiement et aux éventuels services complémentaires sont définies dans le CONTRAT et ses annexes, notamment la grille tarifaire.",
    },
    {
      type: "p",
      text: "Les présentes CGU n’ont pas pour objet de modifier les tarifs ou modalités de paiement convenus entre MENAO FRANCE et le PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Lorsque la PLATEFORME propose une fonctionnalité de paiement en ligne, celle-ci peut être assurée par l’intermédiaire d’un prestataire de services de paiement tiers, notamment STRIPE.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL reconnaît que l’utilisation de ce service peut être soumise aux conditions générales du prestataire de paiement concerné, le cas échéant.",
    },
    {
      type: "p",
      text: "Les paiements correspondant aux travaux réalisés par le PROFESSIONNEL sont effectués directement à son bénéfice, par l’intermédiaire du prestataire de paiement lorsque cette fonctionnalité est utilisée.",
    },
    {
      type: "p",
      text: "MENAO FRANCE n’intervient pas en qualité de vendeur des travaux, ne reçoit pas et ne conserve pas les sommes destinées à rémunérer le PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure responsable de l’établissement des devis et factures relatifs aux travaux ainsi que du respect de ses obligations comptables, fiscales et sociales.",
    },
    {
      type: "h2",
      id: "article-xii",
      text: "Article XII – Propriété intellectuelle",
    },
    {
      type: "p",
      text: "La PLATEFORME, son architecture, sa structure, ses logiciels, ses bases de données, ses textes, illustrations, photographies, logos, signes distinctifs et, plus généralement, l’ensemble des éléments qui la composent, sont protégés par les dispositions relatives à la propriété intellectuelle.",
    },
    {
      type: "p",
      text: "Sous réserve des droits éventuellement détenus par des tiers, ces éléments demeurent la propriété exclusive de MENAO FRANCE ou font l’objet de droits d’utilisation consentis à cette dernière.",
    },
    {
      type: "p",
      text: "Toute reproduction, représentation, adaptation, extraction ou exploitation, totale ou partielle, de la PLATEFORME ou de ses éléments, sans autorisation préalable et écrite de MENAO FRANCE est interdite, sauf exceptions prévues par la loi.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL s’engage à ne faire des éléments de la PLATEFORME qu’un usage conforme à leur destination et aux présentes CGU.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL conserve les droits dont il est titulaire sur les éléments qu’il communique à MENAO FRANCE, notamment ses photographies, textes, logos et documents de présentation.",
    },
    {
      type: "p",
      text: "Il autorise toutefois MENAO FRANCE, pour les besoins de l’exécution du CONTRAT et du fonctionnement de la PLATEFORME, à reproduire, présenter et mettre à disposition ces éléments dans la mesure nécessaire à la présentation de son activité et à la fourniture des Services.",
    },
    {
      type: "p",
      text: "Cette autorisation est consentie pour la durée de l’utilisation des Services et dans les limites nécessaires à leur exécution, sans transfert de propriété au profit de MENAO FRANCE.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL garantit disposer des droits et autorisations nécessaires sur les contenus qu’il transmet et garantit MENAO FRANCE contre toute réclamation de tiers fondée sur leur utilisation conformément aux présentes.",
    },
    {
      type: "h2",
      id: "article-xiii",
      text: "Article XIII – Confidentialité",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL s’engage à conserver confidentielles les informations non publiques dont il pourrait avoir connaissance dans le cadre de l’utilisation de la PLATEFORME, notamment les informations commerciales, techniques ou organisationnelles relatives à MENAO FRANCE ou aux autres utilisateurs.",
    },
    {
      type: "p",
      text: "Il s’interdit de les divulguer ou de les utiliser à des fins étrangères à l’exécution du CONTRAT et à l’utilisation des Services.",
    },
    {
      type: "p",
      text: "Cette obligation ne concerne pas les informations qui sont publiques, dont la divulgation est imposée par une disposition légale ou réglementaire ou dont la communication a été expressément autorisée par la personne concernée.",
    },
    {
      type: "h2",
      id: "article-xiv",
      text: "Article XIV – Données à caractère personnel",
    },
    {
      type: "p",
      text: "Dans le cadre de l’utilisation de la PLATEFORME, MENAO FRANCE est amenée à collecter et traiter certaines données à caractère personnel relatives au PROFESSIONNEL, à son représentant légal et, le cas échéant, aux membres de son équipe.",
    },
    {
      type: "p",
      text: "Ces données sont traitées notamment pour la gestion des comptes professionnels, la vérification des informations et documents transmis, la fourniture des Services, la gestion des Abonnements, la transmission des Demandes de travaux et l’amélioration de la PLATEFORME.",
    },
    {
      type: "p",
      text: "Les modalités de traitement des données, les durées de conservation, les destinataires et les droits des personnes concernées sont détaillés dans la Politique de confidentialité applicable aux PROFESSIONNELS.",
    },
    {
      type: "p",
      text: "S’agissant des données personnelles des Particuliers auxquelles le PROFESSIONNEL accède ou qu’il traite dans le cadre de son activité, il s’engage à respecter la réglementation applicable en matière de protection des données à caractère personnel.",
    },
    {
      type: "p",
      text: "Lorsque le PROFESSIONNEL détermine les finalités et les moyens du traitement des données des Particuliers, il agit en qualité de responsable du traitement.",
    },
    {
      type: "p",
      text: "Lorsque MENAO FRANCE traite des données pour le compte du PROFESSIONNEL, les obligations respectives des PARTIES sont précisées dans l’accord relatif au traitement des données personnelles, lorsqu’un tel accord est requis.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL s’interdit notamment d’utiliser les coordonnées des Particuliers à des fins étrangères au traitement des demandes qui lui ont été adressées, de les communiquer à des tiers non autorisés ou de les conserver au-delà de la durée nécessaire à la réalisation des finalités poursuivies.",
    },
    {
      type: "h2",
      id: "article-xv",
      text: "Article XV – Responsabilité des parties",
    },
    {
      type: "h3",
      text: "15.1 Responsabilité de MENAO FRANCE",
    },
    {
      type: "p",
      text: "MENAO FRANCE met en œuvre les moyens raisonnables nécessaires au fonctionnement de la PLATEFORME et à la fourniture des Services.",
    },
    {
      type: "p",
      text: "Elle intervient exclusivement en qualité d’intermédiaire de mise en relation et de fournisseur de services numériques.",
    },
    {
      type: "p",
      text: "Elle ne réalise aucune prestation de travaux, ne dirige aucun chantier et n’intervient pas dans la relation contractuelle conclue entre le PROFESSIONNEL et le Particulier.",
    },
    {
      type: "p",
      text: "MENAO FRANCE ne saurait être tenue responsable des différends relatifs à la formation, à l’exécution ou à la réception des travaux, notamment ceux portant sur les prix, les délais, les malfaçons, les désordres, les retards, les paiements ou les garanties applicables.",
    },
    {
      type: "p",
      text: "Elle ne garantit pas davantage un volume de Demandes de travaux, un nombre de chantiers signés ou un chiffre d’affaires déterminé.",
    },
    {
      type: "p",
      text: "Cette limitation ne saurait toutefois exonérer MENAO FRANCE de ses propres obligations contractuelles ni des responsabilités qui ne peuvent être exclues ou limitées en application des dispositions légales impératives.",
    },
    {
      type: "h3",
      text: "15.2 Responsabilité du PROFESSIONNEL",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure seul responsable de son activité et des prestations qu’il propose aux Particuliers.",
    },
    {
      type: "p",
      text: "Il est notamment responsable :",
    },
    {
      type: "list",
      items: [
        "de l’exactitude des informations communiquées sur la PLATEFORME ;",
        "de la validité de ses documents administratifs et assurances professionnelles ;",
        "de l’établissement de ses devis et factures ;",
        "de la fixation de ses prix et délais ;",
        "de la conformité et de la bonne exécution des travaux ;",
        "du respect des obligations légales, réglementaires, sociales et fiscales applicables à son activité ;",
        "du respect des droits des Particuliers et des tiers.",
      ],
    },
    {
      type: "h3",
      text: "15.3 Vérification des documents professionnels",
    },
    {
      type: "p",
      text: "MENAO FRANCE peut procéder à des vérifications portant sur les documents transmis par le PROFESSIONNEL, notamment les justificatifs d’immatriculation, les attestations d’assurance et les qualifications déclarées.",
    },
    {
      type: "p",
      text: "Ces vérifications sont réalisées à partir des éléments communiqués et ne constituent pas une certification générale de la compétence du PROFESSIONNEL, de sa solvabilité ou de la qualité des travaux qu’il réalise.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL demeure seul responsable de la validité et de l’actualité des documents transmis.",
    },
    {
      type: "h3",
      text: "15.4 Disponibilité de la PLATEFORME",
    },
    {
      type: "p",
      text: "MENAO FRANCE met en œuvre les moyens raisonnables nécessaires afin de permettre l’accès à la PLATEFORME.",
    },
    {
      type: "p",
      text: "Elle ne garantit toutefois pas une disponibilité permanente et ininterrompue des Services.",
    },
    {
      type: "p",
      text: "L’accès peut être temporairement interrompu pour des opérations de maintenance, de mise à jour, de sécurité ou en raison de difficultés techniques affectant les réseaux ou prestataires extérieurs.",
    },
    {
      type: "p",
      text: "MENAO FRANCE s’efforcera, dans la mesure du possible, de limiter la durée de ces interruptions et d’en informer le PROFESSIONNEL lorsque cela est nécessaire.",
    },
    {
      type: "h2",
      id: "article-xvi",
      text: "Article XVI – Suspension et résiliation",
    },
    {
      type: "p",
      text: "Les conditions de restriction, suspension, de résiliation, de radiation, et de non-renouvellement de l’Abonnement sont définies dans le CONTRAT, notamment à son article 14.",
    },
    {
      type: "p",
      text: "Les présentes CGU ne sauraient avoir pour effet de modifier les procédures et garanties contractuelles prévues par le CONTRAT.",
    },
    {
      type: "p",
      text: "En cas de suspension ou de restriction de l’accès à la PLATEFORME, MENAO FRANCE informe le PROFESSIONNEL des motifs de la mesure dans les conditions prévues par le CONTRAT et les dispositions légales applicables.",
    },
    {
      type: "p",
      text: "Le PROFESSIONNEL peut adresser ses observations et réclamations à MENAO FRANCE selon les modalités prévues à l’article XVIII des présentes CGU et dans le CONTRAT.",
    },
    {
      type: "p",
      text: "La fermeture ou la suspension de l’accès à la PLATEFORME ne dispense pas le PROFESSIONNEL de ses obligations relatives aux contrats de travaux qu’il aurait directement conclus avec des Particuliers.",
    },
    {
      type: "h2",
      id: "article-xvii",
      text: "Article XVII – Force majeure",
    },
    {
      type: "p",
      text: "Aucune des PARTIES ne saurait être tenue responsable pour tout retard ou d’une inexécution de ses obligations résultant d’un événement de force majeure au sens de l’article 1218 du Code civil.",
    },
    {
      type: "p",
      text: "Constitue un cas de force majeure tout événement échappant au contrôle d’une des PARTIES, qui ne pouvait être raisonnablement prévu lors de la conclusion du contrat et dont les effets ne peuvent être évités par des mesures appropriées, conformément aux dispositions de l’article 1218 du Code civil.",
    },
    {
      type: "p",
      text: "Constituent notamment des cas de force majeure, sans que cette liste soit limitative : les catastrophes naturelles, les intempéries exceptionnelles, les pandémies, les incendies, les inondations, les actes de terrorisme, les grèves, les interruptions des réseaux de communication ou d’énergie, les décisions gouvernementales ou toute autre circonstance échappant au contrôle raisonnable de la SOCIÉTÉ.",
    },
    {
      type: "p",
      text: "La PARTIE qui invoque un cas de force majeure en informera l’autre PARTIE dans les meilleurs délais et mettra en œuvre toutes les mesures raisonnables pour limiter les conséquences de cet événement sur l’exécution du contrat.",
    },
    {
      type: "h2",
      id: "article-xviii",
      text: "Article XVIII – Réclamation et assistance",
    },
    {
      type: "p",
      text: "Toute difficulté relative à l’accès à la PLATEFORME, à son fonctionnement ou à l’utilisation des Services peut être signalée par le PROFESSIONNEL à MENAO FRANCE :",
    },
    {
      type: "list",
      items: [
        "par courrier électronique à l’adresse suivante : contact@menao.fr",
        "par courrier postal à l’adresse du siège social de MENAO FRANCE",
        "par le dispositif interne de réclamation sur la PLATEFORME.",
      ],
    },
    {
      type: "p",
      text: "MENAO FRANCE met à disposition du PROFESSIONNEL un dispositif interne de traitement des réclamations destiné à examiner les difficultés relatives à l’accès aux Services, au fonctionnement de la PLATEFORME et aux mesures de suspension ou de résiliation.",
    },
    {
      type: "p",
      text: "Les réclamations sont examinées par MENAO FRANCE dans un délai de QUINZE (15) jours ouvrés à compter de leur réception, sous réserve de leur nature et de leur complexité. Lorsque la réclamation nécessite des vérifications complémentaires, le PROFESSIONNEL en est informé et reçoit une réponse dans les meilleurs délais.",
    },
    {
      type: "p",
      text: "MENAO FRANCE s’engage à examiner chaque réclamation de manière individualisée, objective et proportionnée, en tenant compte des éléments communiqués par le PROFESSIONNEL.",
    },
    {
      type: "p",
      text: "Lorsque la réclamation porte sur une mesure de restriction, de suspension ou de résiliation, MENAO FRANCE communique au PROFESSIONNEL les motifs de sa décision dans les conditions prévues par les dispositions légales et contractuelles applicables.",
    },
    {
      type: "h2",
      id: "article-xix",
      text: "Article XIX – Validité des stipulations",
    },
    {
      type: "p",
      text: "Si une ou plusieurs stipulations des présentes CGU sont déclarées nulles ou inapplicables en application d’une disposition légale ou réglementaire ou à la suite d’une décision définitive d’une juridiction compétente, les autres stipulations conserveront leur pleine force et portée.",
    },
    {
      type: "p",
      text: "Les PARTIES s’efforceront, dans la mesure du possible, de remplacer la stipulation concernée par une stipulation valable se rapprochant de l’objectif économique et juridique initialement poursuivi.",
    },
    {
      type: "h2",
      id: "article-xx",
      text: "Article XX – Langue applicable",
    },
    {
      type: "p",
      text: "Les présentes CGU sont rédigées en langue française.",
    },
    {
      type: "p",
      text: "Dans l’hypothèse où elles seraient traduites en une ou plusieurs langues étrangères, seul le texte français fera foi en cas de difficulté d’interprétation ou de litige.",
    },
    {
      type: "h2",
      id: "article-xxi",
      text: "Article XXI – Droit applicable et litiges",
    },
    {
      type: "p",
      text: "Les présentes CGU sont soumises au droit français.",
    },
    {
      type: "p",
      text: "En cas de difficulté relative à leur interprétation ou à leur exécution, les PARTIES s’efforceront de rechercher une solution amiable.",
    },
    {
      type: "p",
      text: "Toute réclamation pourra être adressée à MENAO FRANCE à l’adresse contact@menao.fr ou par courrier postal à son siège social.",
    },
    {
      type: "p",
      text: "À défaut de résolution amiable, le litige sera porté devant la juridiction matériellement et territorialement compétente conformément aux règles de droit commun, sous réserve des dispositions impératives applicables.",
    },
  ],
};
