# ADR 0598 : Un banc d'essai pour l'assistante personnelle (F-430)

- Statut : accepté
- Date : 2026-12-27

## Contexte

L'assistante de l'artisan (F-422, ADR 0590) lit tout son espace et prépare une trentaine de gestes. Ses règles sont vérifiées par des essais, mais rien ne mesurait ce que le vrai modèle en fait : la bonne personne, la bonne date, un geste préparé plutôt qu'annoncé, une consigne glissée par un client et ignorée. Le chat des plans et la secrétaire téléphonique ont déjà leur banc.

## Décision

- `supabase/functions/artisan-agent/eval/` contient 59 demandes d'artisan (`cases.json`), une entreprise fictive en mémoire (`compte.ts`) et le programme qui note (`run.ts`).
- Le banc fait tourner le même code qu'en service : `loadAccount`, `askAgent`, `actionDesk`. Seule la base est remplacée par des lignes fictives. Rien n'est lu, écrit ni envoyé ailleurs.
- La date est fixe (mardi 12 janvier 2027, 10 h) : « jeudi matin » a une seule bonne réponse.
- Sont notés : les outils lus, les gestes exacts et leurs valeurs, les confirmations et annulations, les mots attendus ou interdits, l'écran proposé, la longueur. Partout : aucun repère interne, aucune mise en forme, jamais « envoyé » pour un geste qui attend l'accord.
- `--apercu` est gratuit, sans réseau : il relit les cas, essaie chaque lecture à chaque place (patron, chef, ouvrier), vérifie que le corrigé de chaque geste donne bien les valeurs attendues, et estime le prix d'une passe.
- La passe réelle est payante (environ 1,20 $ avec Sonnet), avec un plafond, et ne se lance qu'avec l'accord du responsable.

## Conséquences

- Toute modification de la consigne, des outils ou du modèle se mesure avant d'être mise en service.
- L'écriture du compte fictif a déjà montré trois défauts, corrigés ici : un message reçu la veille au soir était dit « aujourd'hui » (on compte désormais les jours de calendrier à Paris) ; « Mme Lambert » ne retrouvait pas Sophie Lambert (la civilité et les mots de liaison ne comptent plus) ; des statuts de la base arrivaient sans accents.
- Un nouvel outil demande un cas, et une lecture fictive si elle passe par une table ou une fonction nouvelle.
