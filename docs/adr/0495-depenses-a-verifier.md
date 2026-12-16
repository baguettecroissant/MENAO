# ADR 0495 — Dépenses « À vérifier » : zéro saisie (F-302, lot 115 C)

Date : 16/12/2026 · Statut : accepté

## Contexte

Une dépense (F-62, ADR 0186) se saisit une par une : photo ou PDF, lecture par l'IA, vérification.
L'artisan qui reçoit vingt factures par mois, ou dont l'ouvrier paie un ticket au comptoir, n'a pas
de voie rapide. Maquette validée : P115Boite (lot 115). Décisions validées le 16/12/2026.

## Décisions

1. **Tout ce qui n'est pas saisi à la main arrive dans « À vérifier »**, dans Dépenses. Une pièce en
   attente ne compte nulle part avant d'être validée : ni marge du mois, ni rentabilité du chantier
   (ADR 0494), ni export CSV, ni envoi au comptable, ni prix d'achat de la bibliothèque.
2. **Dépôt groupé** : jusqu'à 20 fichiers d'un coup (PDF ou photos) sur le site, glissés ou
   choisis ; jusqu'à 20 photos de la photothèque dans l'appli. Chaque pièce est lue par l'IA et
   arrive avec la source « Dépôt groupé ».
3. **Chaque ligne** montre le fournisseur, le type, le numéro et la date, la source, le chantier
   proposé (jamais rangé tout seul, ADR 0494) ou « À classer », et le montant TTC. Actions :
   « Valider », « Ouvrir » (le formulaire d'une dépense, pré-rempli, pour corriger), « Écarter ».
   « Tout valider (n) » ne valide que les pièces sans alerte.
4. **Alerte de doublon** : même fournisseur et même numéro de pièce, ou même fournisseur, même date
   et même montant TTC, face à une dépense enregistrée (« Déjà saisie le … ? ») ou à une autre pièce
   en attente. Sans accents ni majuscules. Un doublon possible n'est jamais validé par « Tout
   valider » ; le patron peut toujours le valider seul, en connaissance de cause.
5. **Ticket de l'équipe** : le chef d'équipe et l'ouvrier envoient un ticket depuis l'appli
   (« Envoyer un ticket » : une photo, un chantier parmi ceux qu'ils voient, un mot facultatif). Ils
   ne voient ni la liste des dépenses ni aucun montant, avant comme après l'envoi. La pièce arrive
   avec « Envoyée par <prénom> », le patron reçoit une notification et valide.
6. **L'adresse e-mail de transfert n'est pas dans cette PR** : seule la valeur `email` existe dans
   le type de la source. Aucun bloc ni adresse n'est affiché.
7. Les échéances fournisseurs dans le récapitulatif du soir : lot D.

## Technique

- **Table à part, `public.expense_pieces`**, plutôt qu'un état sur `expenses`. Les lecteurs de
  `expenses` sont nombreux (marge du mois `app.money_month`, `artisan_chantier_profits`, export CSV,
  `accountant-export`, envoi au comptable, prix des factures de la bibliothèque, listes du site et
  de l'appli, assistant) : avec une table à part, aucun ne peut compter une pièce en attente, et
  aucun n'a été modifié. Une colonne d'état aurait demandé un filtre dans chacun, et le premier
  oubli aurait faussé une marge.
- RLS : lecture par le seul titulaire de la fiche (`app.my_owned_artisan_id()`), aucune écriture
  directe. Ni chef, ni ouvrier, ni équipe MENAO, ni autre entreprise. Tests pgTAP :
  `supabase/tests/database/240_depenses_a_verifier.test.sql`.
- Fonctions : `add_expense_piece` et `expense_ticket_artisan` (service_role seulement, appelées par
  l'Edge Function), `artisan_validate_expense_piece` (crée la dépense par `artisan_save_expense`,
  lui passe le fichier, supprime la pièce ; sans correction, refuse une pièce incomplète) et
  `artisan_dismiss_expense_piece` (supprime la pièce, renvoie le chemin du fichier à retirer).
  Plafond : 300 pièces en attente par entreprise.
- **Edge Function `expense-inbox`** (nouvelle) : vérifie le fichier d'après son contenu, retire les
  métadonnées, le range dans le bucket privé `expense-documents` sous
  `<artisan>/a-verifier/…` (lecture par URL signée, patron seul), le fait lire, puis enregistre la
  pièce. Elle ne répond que `{ status: "ok" }` : rien de ce qui a été lu ne revient à l'appelant,
  donc jamais à l'ouvrier. La lecture elle-même est sortie de `read-expense` vers
  `_shared/expense-reading.ts`, commune aux deux fonctions (même modèle, même consigne, mêmes
  métriques `ai_runs`).
- **Limite horaire** : les lectures restent comptées sur le compteur de l'entreprise
  (`read-expense:user:<patron>`, 60 par heure), partagé entre la saisie une par une, le dépôt groupé
  et les tickets de l'équipe ; un dépôt de 20 fichiers y tient. Au-delà, la pièce est quand même
  rangée, non lue (« Pièce non lue », à ouvrir et compléter) : rien n'est perdu et le coût de l'IA
  reste borné. Les dépôts ont leur propre limite : 60 par heure pour le patron, 20 pour un membre.
- Le chantier proposé : l'indice relevé sur la pièce (`chantier_hint`) est gardé avec la pièce
  jusqu'à sa validation, puis disparaît avec elle. C'est un écart avec l'ADR 0494, qui ne le gardait
  pas : ici la lecture et la vérification n'ont plus lieu au même moment. Le rapprochement reste
  `proposeExpenseChantier` (@menao/core). « Valider » sur une ligne confirme le chantier affiché.
- Logique pure dans `packages/core/src/expense-inbox.ts` (doublons, pièces validables d'un coup,
  libellé de la source, chantier proposé), testée avant le reste.
- Notification `ticket_envoye` (application et push, jamais d'e-mail ; non partagée avec l'équipe) :
  « Karim a envoyé un ticket » / « Leroy Merlin, 94,20 €, pour Rénovation du séjour. À vérifier. »
- Écrans : site `components/pro/expense-inbox.tsx` (dans Dépenses, sous le titre) et
  `/pro/depenses/nouvelle?piece=<id>` ; appli `expense-inbox-card.tsx` (Dépenses), « Choisir
  plusieurs photos » dans « … », `/pro-depense/nouvelle?piece=<id>`, et `/pro-ticket` ouvert depuis
  la fiche du chantier pour le chef et l'ouvrier.

## Conséquences

- Migrations : `20261225080000_types_depenses_a_verifier.sql` (valeur de l'enum, à part) puis
  `20261225090000_depenses_a_verifier.sql`.
- Edge Functions à déployer : `expense-inbox` (nouvelle), `read-expense` (lecture partagée) et
  `notify` (texte de `ticket_envoye`, `packages/emails`).
- Une pièce validée garde d'abord son fichier sous `<artisan>/a-verifier/…` ; depuis F-305, le site
  et l'appli appellent ensuite `expense-inbox` (`action: "ranger"`, patron seul), qui copie le
  fichier sous `<artisan>/<dépense>/…` (comme `process-upload`), met à jour `document_path` puis
  retire l'original. Le déplacement ne se fait pas en SQL (les fichiers sont dans Storage). En
  cas d'échec, la dépense garde sa pièce à l'ancien emplacement.
- Une pièce écartée est supprimée pour de bon, fichier compris. Une pièce validée devient une
  dépense ordinaire (origine « lue par l'IA » si elle a été lue) et suit ses règles.
- Le mot de l'ouvrier est repris dans les notes de la dépense.

## Points ouverts

- Adresse e-mail de transfert (après le DNS), puis échéances fournisseurs (lot D).
- Ticket depuis le site mobile : non fait, l'espace pro du site n'a pas d'écran pour l'équipe à cet
  endroit ; l'envoi est dans l'appli.
- La règle de doublon est appliquée dans `packages/core` et les actions du serveur, pas dans la
  base : un appel direct à `artisan_validate_expense_piece` valide une pièce signalée, ce qui est
  aussi ce que fait « Valider » sur la ligne.
- `TODO(legal)` : durée de conservation des pièces écartées et des justificatifs ; information des
  salariés sur l'envoi de tickets (prénom gardé avec la pièce), voir aussi le `TODO(legal)` des
  comptes d'équipe (`20261107130000_comptes_equipe.sql`).
