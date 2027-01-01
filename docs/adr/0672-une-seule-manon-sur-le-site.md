# ADR 0672 — Une seule Manon à la voix sur le site (F-513)

Date : 1er janvier 2027. Statut : accepté. Remplace l'ADR 0228.

## Contexte

Essais de la direction le 1er janvier 2027, rejoués ensuite en appels simulés :

- deux assistantes se partageaient les appels, l'une pour les particuliers, l'autre pour les artisans.
  Celle qui répondait renvoyait l'artisan vers « Parler à Manon », ou annonçait un transfert sans suite ;
- elle demandait le numéro chiffre par chiffre, et l'écoute coupait les nombres au milieu
  (« quarante-neuf » devenait « 44 » puis « 9 ») ;
- elle commençait parfois sa réponse, s'interrompait et la recommençait ;
- « MENAO » se lisait « Meunao » ;
- la consigne côté artisans citait d'anciens prix et « sans engagement ».

La voix était la bonne : celle de Mistral, comme dans l'espace de l'artisan.

## Décision

1. **Une seule consigne pour tout le monde**, avec les sept outils des deux côtés. La page change
   seulement la première phrase. Plus aucun passage de relais (`voiceSquad` est retiré).
2. **Le numéro se dit comme on veut.** L'écoute attend la fin d'un nombre (1,5 s au plus), et Manon
   laisse un peu plus de temps après avoir demandé un numéro ou une adresse. Elle relit une fois.
3. **`phoneSpeech` prépare le texte dit** dans `voice-speech`, donc pour toutes les assistantes : un
   numéro se lit par paires, « MENAO » se lit « Ménao ». Aucune ponctuation n'est ajoutée : le texte
   arrive par bouts de phrase.
4. **Elle parle après une phrase finie**, non plus sur une phrase encore en cours d'écoute : c'est ce qui
   la faisait recommencer.
5. **Les faits suivent le site** (F-503) : un seul prix, celui de Base ; un an d'abonnement après deux mois
   d'essai ; pas de Kbis quand le registre suffit.

## Conséquences

- La consigne et les réglages restent chez Vapi, hors du dépôt. Un changement d'offre se répercute aussi
  là-bas.
- Deux assistantes existent toujours chez Vapi, avec la même consigne : seule leur première phrase diffère.
- Vapi coupe le texte aux virgules quel que soit le réglage : la consigne demande des phrases avec peu de
  virgules.
