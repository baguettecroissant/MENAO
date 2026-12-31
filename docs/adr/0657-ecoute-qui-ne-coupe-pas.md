# 0657 — Une écoute qui ne coupe pas et ne déforme pas

- Date : 2026-12-31
- Statut : acceptée ; remplace l'écoute en direct et la fin de phrase de l'ADR 0656 (le reste demeure)
- Fonctionnalité : F-497

## Contexte

Premier usage réel de la conversation : très réactive, mais elle perd le début ou la fin des phrases et
écrit mal ce qu'on lui dit. Mesuré sur 24 phrases d'artisan, avec des pauses naturelles et un peu de bruit :
8 coupées, 59 % de mots faux ou perdus. Trois causes :

1. **Le début** : le micro, le contexte audio et son module étaient recréés à chaque phrase, alors que
   l'écran disait déjà « Je vous écoute ».
2. **La fin** : une phrase finie n'attendait que 0,45 s de silence. On respire plus longtemps que cela.
3. **Les mots** : l'écriture en direct (`voxtral-mini-transcribe-realtime-3`) se trompe beaucoup dès qu'il y
   a du bruit ; le même son transcrit d'un bloc donne 6 % de mots faux.

Deux défauts trouvés en chemin, qui touchaient toutes les dictées : `voxtral-mini-latest` désigne encore
le modèle de février 2026, et ce modèle refusait nos mots du bâtiment (« Delta MS » contient un espace) ;
ils n'étaient donc plus jamais envoyés.

## Décision

- **Transcription d'un bloc à chaque pause** (`packages/core/src/phrase-ear.ts`) : après 0,45 s de
  silence, toute la phrase est transcrite. S'il reprend, elle est relue en entier avec la suite. Le texte est
  prêt au moment où l'on sait qu'il a fini : l'attente ne s'ajoute pas.
- **Une oreille qui distingue la voix du bruit** (`packages/core/src/voice-ear.ts`) : seules les fréquences
  de la voix comptent (250 à 3 400 Hz), comparées au bruit ambiant des quatre dernières secondes. Le volume
  seul se trompait : 10 à 26 phrases coupées sur 40 avec un souffle ou un moteur.
- **Dans un bruit fort**, la phrase est relue 0,65 s plus tard : elle n'est finie que si les mots n'ont pas
  changé. Si le bruit ne laisse aucune pause (vent, marteau), elle est relue toutes les 1,7 s, et finie quand
  plus aucun mot ne s'ajoute.
- **Phrases inventées** : sur un claquement, la transcription écrit parfois une phrase entière (« Le
  1er décembre, la TVA… »). Plus de mots qu'on ne peut en dire dans cette durée : elle est jetée.
- **Volume automatique du navigateur coupé** : il montait le bruit dans les silences et écrasait les mots
  dits plus bas. L'enregistrement est amplifié avant la transcription.
- **Il parle avant qu'elle ait fini** (`packages/core/src/talk-over.ts`, ordinateur) : le micro mesure ce qu'il
  reprend de sa voix à elle ; un son trois fois plus fort est celui de l'artisan, et sa phrase est gardée
  depuis son premier mot. Écho trop fort ou pas encore mesuré : rien n'est gardé, elle ne se répond jamais.
- **Fin de phrase** : 1,7 s de silence après une phrase finie, 2,2 s après « Bonjour Manon » ou sans
  point final, 3 s quand la phrase appelle une suite (« un devis pour… »).
- **Micro** : sur ordinateur il reste ouvert toute la conversation, et le son capté entre deux phrases compte.
  Sur téléphone il se rouvre à chaque phrase (l'iPhone baisse la voix sinon), mais « Je vous écoute » ne
  s'affiche qu'une fois le premier son reçu. Les 0,8 s d'avant le premier mot sont toujours gardées.
- **Un bruit** transcrit en « rien » ne déclenche rien ; un « Non » de 0,2 s est entendu.
- **Modèle** : `voxtral-mini-transcribe-3-1` pour toutes les dictées, avec les mots du bâtiment.
  Encombrement (429, 5xx) : redemandé une fois.
- L'écoute en direct est retirée : jeton, liaison et autorisation `wss://` du site.

## Conséquences

- Dans un bruit fort, compter une demi-seconde de plus ; dans un vent violent, 4 à 6 s.
- Réponse environ 1,8 s après le dernier mot au lieu de 0,9 s : voulu, une phrase coupée coûte bien plus.
- Un récit de plus de 20 s se transcrit par parties, coupées dans ses silences.
- Coût : 0,003 $ la minute transcrite ; une phrase à deux pauses est lue trois fois, soit à peu près le
  prix de l'écoute en direct. Plafond horaire des artisans porté à 600 transcriptions.
- L'application du téléphone en profite à sa prochaine version.
