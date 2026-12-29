# ADR 0620 : Manon écrit le devis, la facture et le reste elle-même (F-458)

Date : 29/12/2026. Remplace le point 3 (« jamais par elle ») des trois sortes de gestes de l'ADR 0590.

## Contexte

Premier essai réel de l'assistante par un artisan : il dicte un devis complet pour un nouveau client.
Elle prépare un chantier, garde la dictée en texte, ouvre l'éditeur et répond « dites-moi quand c'est
fait ». La dictée avait aussi écrit « Ménahaut » à la place de MENAO. Une assistante qui dit oui sans
rien faire ne sert à rien : elle doit écrire le devis, faire la facture, noter le règlement.

## Décision

**Elle fait.** Quatorze outils de plus : écrire, envoyer et reprendre un devis ; facture directe,
règlement, avoir, facture d'avancement ; écrire et envoyer un avenant ; réglages de devis, prix de la
bibliothèque, fiche d'un client, horaires, annulation d'un chantier. Un nouveau client, son chantier et
son devis se font dans la même réponse : le résultat d'un geste donne le repère sur lequel enchaîner.

**Deux sortes de gestes.**

1. Ce qui reste dans l'espace se fait aussitôt, avec « Annuler » : chantier, devis et avenant en
   préparation, réglages, prix, fiche, horaires.
2. Ce qui part chez un client, engage l'entreprise ou ne se défait pas attend sur une carte : envoi,
   facture, règlement, avoir, avancement, annulation d'un chantier.

**L'envoi d'un devis garde sa case à cocher** (ADR 0552, article 12.3 du contrat) : jamais cochée
d'avance, demandée à chaque envoi, vérifiée par la base. Un « oui, vas-y » écrit ou dicté ne suffit
pas, et « Tout confirmer » laisse cette carte de côté.

**Les prix ne s'inventent pas.** Le modèle désigne une ligne et un prix ; le cœur
(`agent-quote.ts`) n'accepte ce prix que si l'artisan l'a dit ou s'il vient d'un ouvrage lu, cité par
son code. Sinon la ligne reste « à chiffrer », et le devis ne part pas. Totaux, TVA, remise et
arrondis sont calculés par `packages/core`, jamais par le modèle.

`agent-heard.ts` range à part ce qui a été entendu : les prix dits par l'artisan (« 65 euros », pas
« 65 m² » ni « à 8 h »), les montants de ses propres devis et factures, repris mais montrés comme à
vérifier, et les simples mesures. Un nombre lu dans le message d'un client peut servir de quantité,
jamais de prix. « Oui, mets ça » ne vaut que pour les prix qu'elle vient de proposer. Une quantité
qu'il n'a pas dite reste marquée « à vérifier », même quand son prix est bon.

**Il relit avant d'écrire.** Avant chaque geste d'argent, la fonction relit le devis, les réglages ou
la facture avec les droits de la personne. Un devis modifié ailleurs entre-temps n'est pas écrasé, et
« Annuler » refuse de défaire ce que l'artisan a retouché depuis : un chantier où une note, un message
ou une visite est arrivé ne s'efface plus. La base reste seule juge : les gestes passent par les
fonctions métier existantes. Un avenant commencé se complète, il ne se remplace pas ; il ne part que
tel que la carte le montre. Un avoir s'arrête à ce qui reste de la facture après les avoirs d'avant.

**Une facture de plus se dit.** Une facture attend déjà pour le même client : l'assistante doit dire si
la nouvelle la remplace (`corrige`) ou si c'en est une autre. Rien n'est deviné : deux factures pour un
seul travail, ou une facture perdue, se découvriraient trop tard.

**La carte montre le document** : lignes, quantités, prix, totaux, ce qui reste à chiffrer, et un
bouton pour l'ouvrir. Un devis repris dans la même réponse change sa carte au lieu d'en ajouter une.

**Le nom MENAO.** La transcription reçoit une liste de mots (MENAO, puis le vocabulaire du bâtiment) ;
si le service la refuse, la dictée repart sans elle. Une règle (`menao-name.ts`) remet ensuite le nom
d'aplomb dans la dictée, dans la demande, sur les cartes et dans les réponses.

**Modèle.** Claude Sonnet 5.6 (`AI_AGENT_MODEL`), au prix du 5.5, avec l'effort `medium` écrit en
toutes lettres : sa valeur par défaut a changé d'une version à l'autre. Une coupure ou une surcharge du
service est reprise deux fois, tant qu'il reste le temps de répondre.

## Ce qu'elle ne fait toujours pas

- Signer à la place d'un client, encaisser ou rembourser : MENAO ne touche jamais l'argent des
  chantiers. Elle note un paiement reçu, elle ne le déclenche pas.
- Changer de formule ou modifier le dossier de l'entreprise (assurance, banque, immatriculation).
- Reprendre un devis déjà chez le client et encore valable : c'est le client qui demande une
  modification, ou le devis expire. C'est la règle de l'éditeur, elle n'y ajoute rien.
- Écrire pour un membre de l'équipe : devis, factures et réglages restent réservés au patron.

## Essais

`packages/core` (calcul et gestes), `292_assistante_argent.test.sql` (base), `e2e/assistante.spec.ts`
(parcours, modèle simulé). `eval/run.ts` compte 110 demandes d'artisan : `--apercu` rejoue
gratuitement les gestes attendus par le vrai code, sans juger la compréhension du modèle ; cela
demande un passage payant.
