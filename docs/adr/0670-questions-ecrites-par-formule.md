# ADR 0670 — Questions écrites à l'assistante : une limite par formule (F-511)

Date : 1er janvier 2027. Statut : accepté (décision de la direction du même jour).

## Contexte

Depuis le 29 décembre 2026, rien ne limitait les questions écrites à l'assistante, sauf un garde-fou par
heure. Le téléphone, la conversation à la voix, les SMS et les plans ont déjà leur limite mensuelle. Une
question coûte environ 0,03 € : c'était le seul poste important sans plafond, alors que l'outil pourrait
ouvrir aux artisans avant les demandes de travaux.

## Décision

1. **300 questions par mois en Base, 800 en Premium, 2 000 en Ultimate** (`plans.limites.agents.assistante_questions`),
   pendant les mois offerts comme ensuite. Au plus 6 % du prix de la formule.
2. **Par entreprise, pas par personne** : le patron et son équipe partagent le même compteur.
   `assistant_usage` garde la part de chacun.
3. **Mois civil, heure de Paris**, sans report. Une réponse qui échoue ne compte pas ; effacer la
   discussion ne remet rien à zéro.
4. **Une question parlée ne compte pas** tant qu'il reste des minutes de voix (ADR 0655) : elle est déjà
   mesurée en minutes. Sans minutes (Base, ou minutes épuisées), elle compte comme une question écrite.
   Le navigateur dit que la question est parlée, la base vérifie qu'il reste des minutes.
5. **Ne comptent pas non plus** : ce que l'assistante prépare d'elle-même, les points du matin et du soir,
   les habitudes, l'étape suivante d'une longue demande.
6. **À 80 %**, une ligne sous la discussion dit ce qu'il reste. **À 100 %**, seule la question écrite
   s'arrête, jusqu'au 1er. Devis, factures, agenda et téléphone continuent. Dans l'application, aucun
   lien vers une formule supérieure (règle 10).
7. **Devis, factures et signatures restent illimités**, comme le contrat l'annonce.
8. **La limite se lit avant de s'engager** : une ligne du comparatif des formules, et « Ma formule » montre
   le compteur du mois.
9. **Équipe** : Argent → Recharges de minutes montre, par artisan, questions, conversation, téléphone et coût estimé
   (3 centimes la question, 7 la minute de conversation, 9 la minute au téléphone). Au-delà de 30 € dans le
   mois, 100 € en Ultimate, ceux qui gèrent l'argent reçoivent un message le matin, une fois par artisan et
   par mois. Rien n'est bloqué. Un seul calcul, dans la base (`app.assistant_costs`).

## Conséquences

- Le réglage commun `platform_settings.assistante_questions_mois` disparaît. Changer une limite = une
  migration, avec la ligne du comparatif ; un essai pgTAP vérifie que les deux disent la même chose.
- `admin_voice_usage` ne sert plus à l'écran ; elle reste tant que l'ancien site peut l'appeler.
- La grille annexée au contrat ne parle ni des questions écrites ni des minutes de conversation dans MENAO :
  `TODO(legal)`, deux lignes à faire valider par l'avocate avant les prochaines signatures.
