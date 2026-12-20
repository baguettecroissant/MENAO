# 0518 — Tout par Claude, en direct (F-335)

Date : 20/12/2026

## Contexte

Depuis l'ADR 0304, les appels à Claude passaient en direct par la clé Anthropic, avec un repli
automatique sur OpenRouter (crédits épuisés, clé refusée, débit, panne). Sans clé Anthropic,
OpenRouter servait de passerelle (ADR 0012), avec ses propres noms de modèles
(« anthropic/claude-… »). Les scripts d'évaluation (`eval/*.ts`) ne marchaient qu'avec la clé
OpenRouter : ils lisaient les tarifs et la dépense de la clé sur les API d'OpenRouter.

Choix des associés : **tout passe par Claude**. Un seul fournisseur sous contrat pour l'IA
(règle 11), une seule facture, plus d'intermédiaire qui voit passer les demandes des particuliers.

## Décision

- `supabase/functions/_shared/ai.ts` : un seul chemin, l'API Anthropic en direct
  (`ANTHROPIC_API_KEY`). Plus de repli ni de passerelle OpenRouter, plus de noms
  « anthropic/… ». Modèles inchangés (`claude-haiku-5-5`, `claude-sonnet-5-5`,
  `claude-opus-5-5`, variables `AI_*_MODEL`). `AI_BASE_URL` ne sert qu'aux tests (faux
  serveur de la CI). L'adresse (api.anthropic.com par défaut) et l'absence de jeton sont passées
  explicitement au SDK : les variables `ANTHROPIC_BASE_URL` et `ANTHROPIC_AUTH_TOKEN` d'un poste de
  développement (posées par certains outils) ne peuvent pas détourner la clé vers un autre serveur
  lors d'une évaluation lancée en local.
- `packages/core/src/ai-fallback.ts` (règles du repli) et ses tests sont retirés : plus rien ne
  s'en sert.
- Évaluations : appel direct avec `ANTHROPIC_API_KEY` ; coût calculé sur l'usage renvoyé par
  chaque réponse (entrée, sortie, cache écrit et lu, recherches web) et une table de tarifs
  unique, `supabase/functions/_shared/eval-cost.ts` (date du relevé et lien vers la page des
  tarifs d'Anthropic). `--plafond` s'appuie sur ce coût cumulé et arrête l'évaluation **avant** de
  le dépasser (le cas suivant est compté au prix du plus cher déjà passé).
- CI : `ANTHROPIC_API_KEY` factice et `AI_BASE_URL` vers `apps/web/e2e/mock-ai.mjs`, qui
  répond au format de l'API Messages et accepte l'en-tête `x-api-key`.
- **Exception : la transcription audio** (dictée, F-05, F-19). Anthropic n'en propose pas. Elle
  reste derrière `TranscriptionProvider` : Voxtral chez Mistral en direct (`MISTRAL_API_KEY`,
  posée sur staging le 20/12/2026, transcription vérifiée). Plus aucun appel via OpenRouter ;
  `TRANSCRIBE_BASE_URL` pointe la CI vers le faux serveur (format multipart de Mistral).

Remplace sur ce point l'ADR 0304 (repli OpenRouter) et la partie « passerelle » de l'ADR 0012.

## Conséquences

- Plus de secours si l'API Anthropic tombe ou si les crédits sont épuisés : les fonctions gardent
  leurs replis sans IA existants (formulaire vide, réponse « indisponible », suggestions
  absentes). Surveiller les crédits de la Claude Console (recharge automatique conseillée).
- Les fonctions qui importent `_shared/ai.ts` sont à redéployer.
- Secret `OPENROUTER_API_KEY` : inutile après le déploiement de cette PR (fonctions `transcribe`
  et celles qui importent `_shared/ai.ts`), à retirer de staging. Aucune clé OpenRouter en
  production.
- Les anciens rapports d'évaluation (`anthropic/claude-…`) restent lisibles : la table de tarifs
  reconnaît les deux écritures.
- Tarifs des évaluations à mettre à jour à la main dans `eval-cost.ts` quand Anthropic change ses
  prix (un modèle absent arrête le script avec « Tarif inconnu »).
